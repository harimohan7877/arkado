import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { gzip, gunzip } from "node:zlib";
import { promisify } from "node:util";
import { parsePatch, updatePatch, type Change } from "./catalog-overlay";

// Dedicated private bucket, scoped credentials. A single conditional write
// replaces the cumulative changes against the reviewed, bundled base.
const Key = "catalog/public-kits-v1.delta.gz";
let client: S3Client | undefined;
function storage() {
  const Bucket = process.env.ARKADO_CATALOG_BUCKET;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.ARKADO_CATALOG_ACCESS_KEY_ID;
  const secretAccessKey = process.env.ARKADO_CATALOG_SECRET_ACCESS_KEY;
  if (!Bucket || Bucket === (process.env.R2_BUCKET_NAME || "arkado-uploads") ||
      !endpoint || !accessKeyId || !secretAccessKey) throw new Error("Invalid snapshot configuration");
  client ??= new S3Client({region:"auto",endpoint,maxAttempts:1,credentials:{accessKeyId,secretAccessKey}});
  return {Bucket,client};
}

export async function download(signal: AbortSignal) {
  const {Bucket,client} = storage();
  try {
    const res = await client.send(new GetObjectCommand({Bucket,Key}),{abortSignal:signal});
    if (!res.ETag || !res.Body || !res.ContentLength || res.ContentLength > 16000000)
      throw new Error("Invalid snapshot");
    const raw = await promisify(gunzip)(await res.Body.transformToByteArray(), {maxOutputLength:128000000});
    return {patch:parsePatch(raw.toString()), tag:res.ETag};
  } catch (err) {
    if (err instanceof Error && err.name === "NoSuchKey") return {patch:updatePatch({},[]),tag:undefined};
    throw err;
  }
}

export async function replaceSnapshot(patch: ReturnType<typeof updatePatch>, tag?: string) {
  const {Bucket,client} = storage();
  const entries = Object.entries(patch);
  const raw = JSON.stringify({version:1,count:entries.length,entries});
  if (Buffer.byteLength(raw)>128000000) throw new Error("Snapshot too large");
  const Body = await promisify(gzip)(raw);
  if (Body.length > 16000000) throw new Error("Snapshot too large");
  await client.send(new PutObjectCommand({Bucket,Key,Body,ContentType:"application/gzip",
    CacheControl:"private, no-store",...(tag ? {IfMatch:tag} : {IfNoneMatch:"*"})}),
    {abortSignal:AbortSignal.timeout(6000)});
}

export async function publish(changes: Change[]) {
  const signal = AbortSignal.timeout(6000);
  let current = await download(signal);
  for (let attempt=0; attempt<2; attempt++) {
    try {
      await replaceSnapshot(updatePatch(current.patch,changes),current.tag);
      return;
    } catch (err) {
      if (attempt || !(err instanceof Error) || err.name !== "PreconditionFailed") throw err;
      const newer = await download(signal);
      if (!newer.tag || changes.some(({id}) => JSON.stringify(current.patch[id]) !== JSON.stringify(newer.patch[id])))
        throw new Error("Concurrent edit of same kit");
      current = newer;
    }
  }
}
