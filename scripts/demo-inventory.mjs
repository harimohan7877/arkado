import fs from "node:fs";
import { publicMockPath, reviewedKitMockPath } from "../lib/free-mocks/library.ts";
const input = JSON.parse(fs.readFileSync(process.env.CATALOG_FILE || "data/courses.json", "utf8"));
const rows = input
  .filter((c) => c.is_active)
  .map((c) => {
    const approved = reviewedKitMockPath(c),
      path = approved || (c.demo_html_mock_enabled && publicMockPath(c.demo_html_mock_url)) || "";
    return {
      id: c.id,
      exam: c.exam_id,
      title: c.title,
      language: c.language,
      path,
      review: approved
        ? "approved"
        : path
          ? "needs review"
          : c.demo_html_mock_enabled
            ? "invalid path"
            : "disabled",
    };
  });
const counts = new Map();
for (const row of rows) if (row.path) counts.set(row.path, (counts.get(row.path) || 0) + 1);
const checks = new Map();
for (const path of counts.keys()) {
  let status = fs.existsSync("public" + path) ? "local" : "unchecked";
  if (status === "unchecked" && process.env.CHECK_PUBLIC_R2 === "1") {
    try {
      const res = await fetch("https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev" + path, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
      });
      status = "R2 " + res.status + " " + (res.headers.get("content-type") || "");
    } catch {
      status = "network error";
    }
  }
  checks.set(path, status);
}
function cell(value) {
  const v = String(value ?? "");
  return '"' + (/^[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"';
}
console.log("kit_id,exam_id,title,kit_language,public_path,review,kits_per_path,availability");
for (const row of rows)
  console.log(
    [...Object.values(row), counts.get(row.path) || 0, checks.get(row.path) || ""]
      .map(cell)
      .join(",")
  );
console.error({
  kits: rows.length,
  enabledPaths: rows.filter((r) => r.path).length,
  unique: counts.size,
  approved: rows.filter((r) => r.review === "approved").length,
  checks: [...new Set(checks.values())],
});
