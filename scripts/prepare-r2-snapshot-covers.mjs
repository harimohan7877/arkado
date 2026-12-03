// Dry run by default. --write updates only local fallback cover URLs whose R2 objects respond.
import { readFile, rename, writeFile } from "node:fs/promises";

const snapshot = new URL("../data/courses.json", import.meta.url);
const source = new URL("https://juhffafyorfjtahscups.supabase.co/storage/v1/object/public/arkado-uploads/");
const target = new URL(process.env.R2_PUBLIC_URL || "http://missing.invalid");
if (target.protocol !== "https:" || target.username || target.password || target.search || target.hash) {
  throw new Error("Set R2_PUBLIC_URL to the HTTPS public endpoint of Arkado's R2 bucket.");
}
target.pathname = target.pathname.replace(/\/?$/, "/");

const original = await readFile(snapshot, "utf8");
const courses = JSON.parse(original);
const candidates = new Map();
for (const course of courses) {
  if (typeof course.cover_image !== "string" || !course.cover_image.startsWith(source.href)) continue;
  const key = new URL(course.cover_image).pathname.slice(source.pathname.length);
  if (!key) continue;
  candidates.set(course.cover_image, new URL(target.href + key));
}

const verified = new Map();
const pending = [...candidates];
async function checkCovers() {
  for (;;) {
    const next = pending.pop();
    if (!next) return;
    const [oldUrl, newUrl] = next;
    try {
      const response = await fetch(newUrl, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(8000) });
      if (response.ok && response.headers.get("content-type")?.startsWith("image/")) {
        verified.set(oldUrl, newUrl.href);
      }
    } catch {
      // Keep the existing cover when the R2 copy cannot be verified.
    }
  }
}
await Promise.all(Array.from({ length: 6 }, checkCovers));
const changed = courses.filter((course) => verified.has(course.cover_image)).length;
console.log({ uniqueCandidates: candidates.size, verified: verified.size, unresolved: candidates.size - verified.size, changed });
if (process.argv.includes("--write") && changed) {
  for (const course of courses) course.cover_image = verified.get(course.cover_image) ?? course.cover_image;
  if ((await readFile(snapshot, "utf8")) !== original) throw new Error("Snapshot changed during verification. Run again.");
  const temp = new URL(`../data/.courses-r2-${process.pid}.json`, import.meta.url);
  await writeFile(temp, JSON.stringify(courses, null, 2) + "\n", { flag: "wx" });
  await rename(temp, snapshot);
}
