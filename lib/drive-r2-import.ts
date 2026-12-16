import { createHash, createSign } from "node:crypto";

const TYPES = {
  pdf: { accepts: ["application/pdf"], max: 12 * 1024 ** 2 },
  html: { accepts: ["text/html"], max: 3 * 1024 ** 2 },
  logo: { accepts: ["image/png", "image/jpeg", "image/webp"], max: 3 * 1024 ** 2 },
} as const;

export type ImportKind = keyof typeof TYPES;
export type ImportItem = { fileId: string; kind: ImportKind };
export type BatchItem = ImportItem | { fileId: string; kind: "legacy-logo" };
export type FolderPolicy = Record<ImportKind, readonly string[]>;
type Fetch = typeof fetch;
export class ImportError extends Error {}
const idPattern = /^[a-zA-Z0-9_-]{10,150}$/;

export function parseImportInput(value: unknown): { mode: "check" | "copy"; items: BatchItem[] } {
  if (!value || typeof value !== "object") throw new ImportError("Invalid request");
  const { mode, items } = value as { mode?: unknown; items?: unknown };
  if ((mode !== "check" && mode !== "copy") || !Array.isArray(items) || !items.length || items.length > 2) {
    throw new ImportError("Use check or copy with 1–2 files");
  }
  const seen = new Set<string>();
  const validated = items.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new ImportError("Invalid file");
    const { fileId, kind } = item as Partial<BatchItem>;
    if (typeof fileId !== "string" || seen.has(fileId)) throw new ImportError("Invalid or duplicate file");
    seen.add(fileId);
    if (kind === "legacy-logo" && /^[0-9]{1,12}$/.test(fileId)) return { fileId, kind } as const;
    if (!idPattern.test(fileId) || typeof kind !== "string" || !Object.hasOwn(TYPES, kind)) {
      throw new ImportError("Invalid or duplicate file");
    }
    return { fileId, kind };
  });
  return { mode, items: validated };
}

export function parseFolderPolicy(json: string): FolderPolicy {
  const policy = JSON.parse(json) as Partial<FolderPolicy> | null;
  if (!policy || typeof policy !== "object") throw new Error("Missing folder policy");
  for (const kind of Object.keys(TYPES) as ImportKind[]) {
    const ids = policy[kind];
    if (!Array.isArray(ids) || ids.length > 100 ||
      ids.some(id => typeof id !== "string" || !idPattern.test(id))) throw new Error("Invalid folder policy");
  }
  return policy as FolderPolicy;
}

const tokenEndpoint = "https://oauth2.googleapis.com/token";

export async function getDriveImportToken(json: string, request: Fetch = fetch): Promise<string> {
  const account = JSON.parse(json) as { client_email?: unknown; private_key?: unknown };
  if (typeof account.client_email !== "string" || !account.client_email.endsWith(".iam.gserviceaccount.com") ||
    typeof account.private_key !== "string") throw new Error("Invalid Drive service account");
  const encode = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const contents = encode({ alg: "RS256", typ: "JWT" }) + "." + encode({
    iss: account.client_email, scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: tokenEndpoint, iat: now, exp: now + 900,
  });
  const signature = createSign("RSA-SHA256").update(contents).sign(account.private_key, "base64url");
  const response = await request(tokenEndpoint, {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: contents + "." + signature }),
  });
  if (!response.ok) throw new Error("Drive sign-in unavailable");
  const token = (await response.json()).access_token;
  if (typeof token !== "string" || !token) throw new Error("Drive access unavailable");
  return token;
}

function extension(type: string, data: Buffer): string {
  const prefix = data.subarray(0, 1024);
  if (type === "application/pdf" && prefix.subarray(0, 5).toString() === "%PDF-") return "pdf";
  if (type === "text/html" && /^\s*(?:<!doctype\s+html\b|<html\b)/i.test(prefix.toString("utf8").replace(/^\uFEFF/, ""))) return "html";
  if (type === "image/png" && prefix.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (type === "image/jpeg" && prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) return "jpg";
  if (type === "image/webp" && prefix.subarray(0, 4).toString() === "RIFF" && prefix.subarray(8, 12).toString() === "WEBP") return "webp";
  throw new ImportError("File content does not match its format");
}

export async function readDriveImport(item: ImportItem, policy: FolderPolicy, token: string, request: Fetch = fetch) {
  const shape = TYPES[item.kind];
  const source = "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(item.fileId);
  const signal = AbortSignal.timeout(10000);
  const options = { headers: { Authorization: "Bearer " + token }, redirect: "error", cache: "no-store", signal } as const;
  const meta = await request(source + "?supportsAllDrives=true&fields=parents,mimeType,size,trashed,md5Checksum", options);
  if (!meta.ok) throw new ImportError("Drive file unavailable to importer");
  const { parents, mimeType, size, trashed, md5Checksum } = await meta.json();
  const expected = Number(size);
  if (trashed !== false || !Array.isArray(parents) || !parents.some(p => policy[item.kind].includes(p)) ||
    !(shape.accepts as readonly string[]).includes(mimeType) ||
    !Number.isSafeInteger(expected) || expected < 1 || expected > shape.max ||
    typeof md5Checksum !== "string" || !/^[a-f0-9]{32}$/i.test(md5Checksum)) {
    throw new ImportError("Drive file outside approved folders, format or size");
  }
  const media = await request(source + "?supportsAllDrives=true&alt=media", options);
  if (!media.ok || !media.body) throw new ImportError("Drive download unavailable");
  const reader = media.body.getReader();
  const parts: Buffer[] = [];
  let sizeRead = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      sizeRead += chunk.value.length;
      if (sizeRead > expected) throw new ImportError("Drive file changed or exceeded size");
      parts.push(Buffer.from(chunk.value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const data = Buffer.concat(parts);
  if (sizeRead !== expected || createHash("md5").update(data).digest("hex") !== md5Checksum.toLowerCase()) {
    throw new ImportError("Drive file changed during download");
  }
  const ext = extension(mimeType, data);
  const sha = createHash("sha256").update(data).digest("hex");
  const key = "drive-import/" + (item.kind === "logo" ? "logos" : "demos") + "/" + sha + "." + ext;
  return { data, key, contentType: mimeType as string };
}

const LEGACY_LOGO_SOURCE = "https://juhffafyorfjtahscups.supabase.co/storage/v1/object/public/arkado-uploads/";

export async function readLegacyLogo(examId: string, request: Fetch = fetch) {
  if (!/^[0-9]{1,12}$/.test(examId)) throw new ImportError("Invalid exam ID");
  const key = `images/exams/${examId}.jpg`;
  const res = await request(LEGACY_LOGO_SOURCE + key, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!res.ok || !res.body) throw new ImportError(`Legacy logo unavailable (HTTP ${res.status})`);
  const reader = res.body.getReader();
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.length;
      if (bytes > TYPES.logo.max) throw new ImportError("Legacy logo exceeds size limit");
      chunks.push(Buffer.from(part.value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const data = Buffer.concat(chunks);
  extension("image/jpeg", data);
  return { data, key, contentType: "image/jpeg" };
}
