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
const makeRequest = (mode = "check", from = origin) => new NextRequest(origin + "/api/admin/drive-r2", {
  method: "POST", headers: { origin: from, "Content-Type": "application/json" },
  body: JSON.stringify({ mode, items: [{ fileId, kind: "html" }] }),
});
beforeEach(() => {
  vi.clearAllMocks();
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
});
