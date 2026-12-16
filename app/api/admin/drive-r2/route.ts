import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getDriveImportToken, ImportError, parseFolderPolicy, parseImportInput, readDriveImport, readLegacyLogo } from "@/lib/drive-r2-import";
import { isR2Configured, r2Upload } from "@/lib/r2";

export const runtime = "nodejs";
export const maxDuration = 60;

function verifyPreviewImporterToken(req: NextRequest): boolean {
  if (process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "dot/drive-r2-preview") return false;
  const secret = process.env.ARKADO_DRIVE_IMPORT_PREVIEW_TOKEN;
  const supplied = req.headers.get("x-arkado-import-token");
  const tokenPattern = /^[a-f0-9]{64}$/;
  if (!secret || !supplied || !tokenPattern.test(secret) || !tokenPattern.test(supplied)) return false;
  return timingSafeEqual(Buffer.from(secret, "hex"), Buffer.from(supplied, "hex"));
}

export async function POST(req: NextRequest) {
  const response = (data: unknown, status = 200) =>
    NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
  const previewTokenRequest = req.headers.has("x-arkado-import-token");
  const authenticated = previewTokenRequest ? verifyPreviewImporterToken(req) : await verifyAdminSession(req);
  if (!authenticated) return response({ error: "Unauthorized" }, 401);
  // Reject cross-origin writes even if the browser has an admin cookie.
  if (req.headers.get("origin") !== req.nextUrl.origin) return response({ error: "Invalid origin" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return response({ error: "Expected JSON" }, 415);
  const stream = req.body?.getReader();
  if (!stream) return response({ error: "Expected request body" }, 400);
  let input: ReturnType<typeof parseImportInput>;
  try {
    const chunks: Buffer[] = [];
    let bytes = 0;
    for (;;) {
      const result = await stream.read();
      if (result.done) break;
      bytes += result.value.length;
      if (bytes > 4096) return response({ error: "Request too large" }, 413);
      chunks.push(Buffer.from(result.value));
    }
    input = parseImportInput(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch (error) {
    return response({ error: error instanceof ImportError ? error.message : "Invalid request" }, 400);
  } finally {
    await stream.cancel().catch(() => {});
  }
  if (previewTokenRequest && input.items.some(item => item.kind === "legacy-logo")) {
    return response({ error: "Legacy logos require an admin session" }, 403);
  }
  if (input.mode === "copy" && !isR2Configured()) return response({ error: "R2 import is not configured" }, 503);
  let sources: ReturnType<typeof parseFolderPolicy> = { pdf: [], html: [], logo: [] };
  let token = "";
  if (input.items.some(item => item.kind !== "legacy-logo")) {
    const configuration = process.env.ARKADO_DRIVE_IMPORT_FOLDERS;
    const service = process.env.ARKADO_DRIVE_IMPORT_SERVICE_ACCOUNT;
    if (!configuration || !service) return response({ error: "Drive import is not configured" }, 503);
    try {
      sources = parseFolderPolicy(configuration);
      token = await getDriveImportToken(service);
    } catch {
      return response({ error: "Drive import access is unavailable" }, 502);
    }
  }
  const results = [];
  for (const item of input.items) {
    try {
      const asset = item.kind === "legacy-logo"
        ? await readLegacyLogo(item.fileId)
        : await readDriveImport(item, sources, token);
      const url = input.mode === "copy"
        ? await r2Upload(asset.key, asset.data, asset.contentType, {
          contentDisposition: asset.contentType === "text/html" ? "attachment" : undefined,
          onlyIfAbsent: item.kind === "legacy-logo",
          abortSignal: AbortSignal.timeout(7000),
        })
        : undefined;
      if (input.mode === "copy" && !url) throw new ImportError("R2 upload failed");
      results.push({ fileId: item.fileId, status: url ? item.kind === "legacy-logo" ? "stored-or-present" : "copied" : "checked", key: asset.key, bytes: asset.data.length, url });
    } catch (error) {
      results.push({ fileId: item.fileId, status: "failed", error: error instanceof ImportError ? error.message : "Transfer failed" });
    }
  }
  return response({ results }, results.every(result => result.status === "failed") ? 422 : 200);
}
