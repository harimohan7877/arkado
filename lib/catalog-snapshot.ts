import {applyPatch, type Change} from "./catalog-overlay";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { sanitizePublicCourse } from "./public-course";
import type { StudyKit } from "./store-types";

let snapshot: Promise<StudyKit[]> | undefined;
function bundledKits() {
  return (snapshot ??= readFile(join(process.cwd(), "data/public-kits.json.gz"))
    .then(promisify(gunzip))
    .then((raw) =>
      (JSON.parse(raw.toString()) as StudyKit[])
        .filter((k) => k.is_active)
        .map(sanitizePublicCourse)
    )
    .catch((error) => {
      snapshot = undefined;
      throw error;
    }));
}

let recent: StudyKit[] | undefined;
let until = 0;
let pending: Promise<StudyKit[]> | undefined;
let revision = 0;

export function savedKits() {
  if (process.env.ARKADO_CATALOG_R2 !== "1") return bundledKits();
  if (recent && Date.now() < until) return Promise.resolve(recent);
  const generation = revision;
  return pending ??= (async () => {
    const base = await bundledKits();
    let rows: StudyKit[];
    try {
      const {download} = await import("./catalog-r2");
      const {patch,tag} = await download(AbortSignal.timeout(1200));
      if (!tag && recent) throw new Error("Missing snapshot");
      rows = tag ? applyPatch(base,patch) : base;
    } catch {
      console.warn("catalog_snapshot_read_failed");
      rows = recent ?? base;
    }
    if (generation === revision) {
      recent = rows;
      until = Date.now()+60000;
    }
    return rows;
  })().finally(()=>{ if (generation === revision) pending = undefined; });
}

// DB writes are authoritative. Never make an admin retry a successful DB
// mutation because the secondary snapshot failed.
export async function syncSnapshot(changes: Change[]) {
  if (process.env.ARKADO_CATALOG_R2 !== "1") return;
  try {
    const {publish} = await import("./catalog-r2");
    await publish(changes);
  } catch {
    console.error("catalog_snapshot_publish_failed", {count:changes.length});
  } finally {
    revision++;
    pending = undefined;
    until = 0;
  }
}
