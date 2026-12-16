import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { parseFolderPolicy, parseImportInput, readDriveImport, readLegacyLogo } from "../lib/drive-r2-import";

const fileId = "test_file_01234";
const folder = "test_folder_1234";
const pdf = Buffer.from("%PDF-1.7\ntest");
const html = Buffer.from("<!doctype html><html></html>");
const policy = { pdf: [folder], html: [folder], logo: [] };
function driver(parent = folder, body = pdf, type = "application/pdf", expected = body) {
  const meta = {
    parents: [parent], trashed: false, size: String(expected.length), mimeType: type,
    md5Checksum: createHash("md5").update(expected).digest("hex"),
  };
  return vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(meta))
    .mockResolvedValueOnce(new Response(new Uint8Array(body)));
}
describe("Drive importer", () => {
  it("accepts bounded check or copy jobs", () => {
    expect(parseImportInput({ mode: "check", items: [{ fileId, kind: "pdf" }] })).toEqual({
      mode: "check", items: [{ fileId, kind: "pdf" }],
    });
    for (const item of [{ fileId: "https://invalid.example", kind: "pdf" }, { fileId, kind: "constructor" }]) {
      expect(() => parseImportInput({ mode: "copy", items: [item] })).toThrow();
    }
    expect(() => parseImportInput({ mode: "copy", items: [{ fileId, kind: "pdf" }, { fileId, kind: "html" }] })).toThrow();
  });
  it("does not download a file outside the allowed parent", async () => {
    const fetcher = driver("different_folder_12345");
    await expect(readDriveImport({ fileId, kind: "pdf" }, policy, "fake", fetcher)).rejects.toThrow("outside approved");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("uses only official Drive hosts, disallows redirects and derives repeatable content keys", async () => {
    const fetcher = driver();
    const found = await readDriveImport({ fileId, kind: "pdf" }, policy, "fake", fetcher);
    expect(found.key).toBe("drive-import/demos/" + createHash("sha256").update(pdf).digest("hex") + ".pdf");
    for (const [url, opts] of fetcher.mock.calls) {
      expect(new URL(String(url)).origin).toBe("https://www.googleapis.com");
      expect(opts?.redirect).toBe("error");
    }
  });
  it("checks actual bytes and rejects changed downloads", async () => {
    await expect(readDriveImport({ fileId, kind: "pdf" }, policy, "fake", driver(folder, html))).rejects.toThrow("format");
    await expect(readDriveImport({ fileId, kind: "pdf" }, policy, "fake", driver(folder, Buffer.from("%PDF-different"), "application/pdf", pdf))).rejects.toThrow("exceeded");
    await expect(readDriveImport({ fileId, kind: "html" }, policy, "fake", driver(folder, html, "text/html"))).resolves.toMatchObject({ contentType: "text/html" });
  });
  it("limits legacy logos to the fixed public exam image path", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(new Uint8Array([255, 216, 255, 217])));
    await expect(readLegacyLogo("../orders", request)).rejects.toThrow("Invalid exam ID");
    expect(request).not.toHaveBeenCalled();
    await expect(readLegacyLogo("1002", request)).resolves.toMatchObject({ key: "images/exams/1002.jpg", contentType: "image/jpeg" });
    expect(request).toHaveBeenCalledWith(
      "https://juhffafyorfjtahscups.supabase.co/storage/v1/object/public/arkado-uploads/images/exams/1002.jpg",
      expect.objectContaining({ redirect: "error" }),
    );
  });
  it("requires an explicit allowlist for each type", () => {
    expect(parseFolderPolicy(JSON.stringify(policy))).toEqual(policy);
    expect(() => parseFolderPolicy(JSON.stringify({ html: [folder] }))).toThrow();
  });
});
