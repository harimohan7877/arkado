import type { Exam } from "@/lib/store-types";

// Preserve the original owner of each shared URL. Pin only the other
// record when its derived title matches the audited collision. Admin
// slugs take precedence. Never depend on board or category sort order.
const sharedPaths = new Map([
  ["8438", "lic-aao-notes-mcq-books"],
  ["8439", "lic-ado-notes-mcq-books"],
  ["8441", "niacl-ao-notes-mcq-books"],
  ["8229", "dsssb-accounts-statistical-legal-revenue-notes-mcq-books"],
  ["8427", "nabard-grade-a-notes-mcq-books"],
  ["8428", "rbi-grade-b-notes-mcq-books"],
]);

export function slugifyExamText(text: string | undefined | null): string {
  const clean = (text || "")
    .toLowerCase()
    .replace(/\|.*$/, "") // drop " | Arkado" style suffixes from meta titles
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, ""); // strip accents
  return clean.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function examSlug(exam: Pick<Exam, "id" | "slug"> & { meta_title?: string; name?: string }): string {
  if (exam.slug && exam.slug.trim()) return exam.slug.trim();
  const fromTitle = slugifyExamText(exam.meta_title);
  if (fromTitle && sharedPaths.get(String(exam.id)) === fromTitle) return fromTitle + "-" + exam.id;
  if (fromTitle) return fromTitle;
  const fromName = slugifyExamText(exam.name);
  if (fromName) return fromName;
  return `exam-${exam.id}`;
}

/** Match an exam by its canonical slug, its DB slug, or its numeric id. */
export function findExamBySlug<
  T extends Pick<Exam, "id" | "slug"> & { meta_title?: string; name?: string },
>(exams: T[], param: string): T | undefined {
  const clean = param.toLowerCase().trim();
  if (/^\d+$/.test(clean)) return exams.find(e => String(e.id) === clean);
  return (
    exams.find((e) => examSlug(e) === param || e.slug === param || e.id === param) ||
    exams.find((e) => examSlug(e).toLowerCase() === clean || String(e.id).toLowerCase() === clean)
  );
}
