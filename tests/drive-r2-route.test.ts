import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-auth", () => ({ verifyAdminSession: vi.fn() }));
vi.mock("@/lib/r2", () => ({ isR2Configured: () => true, r2Upload: vi.fn() }));
vi.mock("@/lib/drive-r2-import", async (importOriginal) => {
  const mod = await importOriginal<typeof import("../lib/drive-r2-import")>();
  return { ...mod, getDriveImportToken: vi.fn(), readDriveImport: vi.fn() };
});

import { POST } from "../app/api/admin/drive-r2/route";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getDriveImportToken, readDriveImport } from "@/lib/drive-r2-import";
import { r2Upload } from "@/lib/r2";

const origin = "https://www.arkado.store";
const fileId = "demo_file_1234567";
const makeRequest = (mode = "check", from = origin, token?: string, kind = "html") => new NextRequest(origin + "/api/admin/drive-r2", {
  method: "POST", headers: { origin: from, "Content-Type": "application/json", ...(token !== undefined ? { "x-arkado-import-token": token } : {}) },
  body: JSON.stringify({ mode, items: [{ fileId: kind === "legacy-logo" ? "5125" : fileId, kind }] }),
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "");
  vi.stubEnv("ARKADO_DRIVE_IMPORT_PREVIEW_TOKEN", "");
  vi.stubEnv("ARKADO_DRIVE_IMPORT_FOLDERS", '{"pdf":[],"html":["demo_folder_1234"],"logo":[]}');
  vi.stubEnv("ARKADO_DRIVE_IMPORT_SERVICE_ACCOUNT", "test-only");
  vi.mocked(verifyAdminSession).mockResolvedValue(true);
  vi.mocked(getDriveImportToken).mockResolvedValue("test-token");
  vi.mocked(readDriveImport).mockResolvedValue({
    key: "drive-import/demos/test.html", data: Buffer.from("<!doctype html>"), contentType: "text/html",
  });
  vi.mocked(r2Upload).mockResolvedValue("https://example.test/demo.html");
});
afterEach(() => vi.unstubAllEnvs());

describe("Drive to R2 admin route", () => {
  it("blocks unauthenticated and cross-origin calls before Drive access", async () => {
    vi.mocked(verifyAdminSession).mockResolvedValueOnce(false);
    expect((await POST(makeRequest())).status).toBe(401);
    expect((await POST(makeRequest("check", "https://another.example"))).status).toBe(403);
    expect(readDriveImport).not.toHaveBeenCalled();
  });
  it("validates files without writing to R2 in check mode", async () => {
    expect((await (await POST(makeRequest())).json()).results[0].status).toBe("checked");
    expect(r2Upload).not.toHaveBeenCalled();
  });
  it("copies HTML as an attachment, not an inline storefront page", async () => {
    expect((await (await POST(makeRequest("copy"))).json()).results[0].status).toBe("copied");
    expect(r2Upload).toHaveBeenCalledWith("drive-import/demos/test.html", expect.any(Buffer), "text/html",
      expect.objectContaining({ contentDisposition: "attachment" }));
  });

  describe("scoped Preview importer token", () => {
    const token = "a".repeat(64);

    beforeEach(() => {
      vi.stubEnv("VERCEL_ENV", "preview");
      vi.stubEnv("VERCEL_GIT_COMMIT_REF", "dot/drive-r2-preview");
      vi.stubEnv("ARKADO_DRIVE_IMPORT_PREVIEW_TOKEN", token);
      vi.mocked(verifyAdminSession).mockResolvedValue(false);
    });

    it("allows an exact token for a check without creating or using an admin session", async () => {
      expect((await POST(makeRequest("check", origin, token))).status).toBe(200);
      expect(verifyAdminSession).not.toHaveBeenCalled();
      expect(readDriveImport).toHaveBeenCalledOnce();
      expect(r2Upload).not.toHaveBeenCalled();
    });

    it.each([
      ["VERCEL_ENV", "production"],
      ["VERCEL_GIT_COMMIT_REF", "other-preview"],
      ["ARKADO_DRIVE_IMPORT_PREVIEW_TOKEN", ""],
    ])("rejects the token when %s is %s", async (name, value) => {
      vi.stubEnv(name, value);
      expect((await POST(makeRequest("check", origin, token))).status).toBe(401);
      expect(getDriveImportToken).not.toHaveBeenCalled();
    });

    it("rejects wrong or malformed tokens before touching Drive", async () => {
      for (const invalid of ["b".repeat(64), "bad", ""]) {
        expect((await POST(makeRequest("check", origin, invalid))).status).toBe(401);
      }
      expect(getDriveImportToken).not.toHaveBeenCalled();
    });

    it("keeps the origin and legacy-source restrictions", async () => {
      expect((await POST(makeRequest("check", "https://another.example", token))).status).toBe(403);
      expect((await POST(makeRequest("copy", origin, token, "legacy-logo"))).status).toBe(403);
      expect(getDriveImportToken).not.toHaveBeenCalled();
      expect(r2Upload).not.toHaveBeenCalled();
    });
  });
});
