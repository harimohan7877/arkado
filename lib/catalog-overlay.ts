import type { StudyKit } from "./store-types";
import { sanitizePublicCourse } from "./public-course";

export type Change = { id: string; [key: string]: unknown };
type Patch = Record<string, StudyKit | null>;
const scalar = ("id title slug exam_id exam_board category category_label badge short_description " +
  "original_price price discount_percent rating rating_count pages_count format language cover_image " +
  "sample_pdf_url cbt_paper_code demo_html_mock_enabled demo_html_mock_url verified_demo_html_mock_url " +
  "priority created_at updated_at meta_title meta_description is_featured featured_priority " +
  "is_new_arrival new_arrival_priority show_in_slider slider_tagline").split(" ");
const strings = (v: unknown) => Array.isArray(v) ? v.filter(x => typeof x === "string") : [];

function project(row: Change) {
  if (!row.id || typeof row.title !== "string" || !row.title.trim() ||
      typeof row.price !== "number" || !Number.isFinite(row.price) || row.price < 0) {
    throw new Error("Invalid public kit");
  }
  const out: Record<string, unknown> = { is_active: true };
  for (const k of scalar) {
    if (["string","number","boolean"].includes(typeof row[k])) out[k] = row[k];
  }
  for (const k of ["subjects","highlights","bundle_items"]) {
    if (Array.isArray(row[k])) out[k] = strings(row[k]);
  }
  out.syllabus_preview = Array.isArray(row.syllabus_preview)
    ? row.syllabus_preview.filter(x => typeof x?.subject === "string")
      .map(x => ({subject:x.subject, chapters:strings(x.chapters)})) : [];
  return out as unknown as StudyKit;
}

export function updatePatch(previous: Patch, changes: Change[]): Patch {
  const next = new Map(Object.entries(previous));
  for (const row of changes) {
    if (typeof row.id !== "string" || !row.id.trim()) throw new Error("Invalid kit id");
    next.set(row.id, row.is_active === false ? null : project(row));
  }
  return Object.fromEntries(next);
}

export function parsePatch(raw: string): Patch {
  const doc = JSON.parse(raw);
  if (doc?.version !== 1 || !Array.isArray(doc.entries) || doc.entries.length !== doc.count)
    throw new Error("Invalid catalog patch");
  const rows = new Map<string, StudyKit | null>();
  for (const [id, row] of doc.entries) {
    if (typeof id !== "string" || !id || rows.has(id) ||
        (row !== null && (row.id !== id || row.is_active !== true))) throw new Error("Invalid entry");
    rows.set(id, row === null ? null : project(row));
  }
  return Object.fromEntries(rows);
}

export function applyPatch(base: StudyKit[], patch: Patch) {
  const rows = new Map(base.map(row => [String(row.id),row]));
  for (const [id,row] of Object.entries(patch)) {
    if (row === null) rows.delete(id);
    else rows.set(id,sanitizePublicCourse(row));
  }
  return [...rows.values()];
}

// Only called with a complete, count-checked primary admin inventory.
// Compare the allowlisted representation, never serialized admin objects.
export function inventoryDelta(base: StudyKit[], inventory: Change[]) {
  if (!inventory.length || new Set(inventory.map(k=>String(k.id))).size !== inventory.length)
    throw new Error("Unverified inventory");
  const active = inventory.filter(k=>k.is_active !== false);
  const current = updatePatch({},active);
  const patch = new Map(Object.entries(current));
  for (const kit of base) {
    const id = String(kit.id);
    const value = patch.get(id);
    if (!value) patch.set(id,null);
    else if (JSON.stringify(value) === JSON.stringify(project({...kit,id}))) patch.delete(id);
  }
  return Object.fromEntries([...patch].sort(([a],[b])=>a.localeCompare(b)));
}
