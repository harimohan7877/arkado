import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { sanitizePublicCourse } from "./public-course";
import type { StudyKit } from "./store-types";

let snapshot: Promise<StudyKit[]> | undefined;
export function savedKits() {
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
