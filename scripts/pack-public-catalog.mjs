// Input is a reviewed public /api/courses export. Never pack admin rows.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const [file, expected] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, "utf8"));
const fields = new Set(
  "id slug title exam_board category category_id category_label badge short_description original_price price discount_percent rating rating_count highlights subjects syllabus_preview pages_count format language cover_image show_in_slider slider_tagline sample_pdf_url is_active is_featured featured_priority is_new_arrival new_arrival_priority exam_id updated_at demo_html_mock_enabled demo_html_mock_url meta_title meta_description priority cbt_paper_code verified_demo_html_mock_url".split(
    " "
  )
);
if (!Array.isArray(rows) || !rows.length || rows.length !== Number(expected))
  throw Error("Unexpected count");
for (const key of ["id", "slug"]) {
  if (new Set(rows.map((row) => row[key])).size !== rows.length) throw Error("Duplicate " + key);
}
for (const row of rows) {
  if (
    !row.id ||
    !row.slug ||
    !row.title ||
    row.is_active !== true ||
    !Number.isFinite(row.price) ||
    Object.keys(row).some((key) => !fields.has(key)) ||
    /"(drive_url|file_url|access_token|service_role|email|phone|password)"\s*:/i.test(
      JSON.stringify(row)
    )
  )
    throw Error("Review public export before packing");
}
writeFileSync("data/public-kits.json.gz", gzipSync(JSON.stringify(rows), { level: 9 }));
