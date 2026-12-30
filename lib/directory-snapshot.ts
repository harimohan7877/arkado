import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import type { Tree } from "./search-directory";

// Public-only tree. Never use this projection to restore admin records.
let snapshot: Promise<Tree[]> | undefined;
export function savedDirectory() {
  return snapshot ??= readFile(join(process.cwd(), "data/public-directory.json.gz"))
    .then(promisify(gunzip))
    .then(raw => JSON.parse(raw.toString()) as Tree[])
    .catch(error => {
      snapshot = undefined;
      throw error;
    });
}
