import { examSlug } from "./exam-slug";
import type { Exam, StudyKit } from "./store-types";

// Compare relationships, not fixed totals. Removing an exam and its kits
// together should never require updating a magic count.
export function checkDirectory(
  kits: Pick<StudyKit, "exam_id" | "category" | "slug" | "id">[],
  exams: Pick<Exam, "id" | "slug" | "name" | "meta_title" | "category_id">[],
  categories: { id: string }[]
) {
  const groups = new Set(categories.map(c => c.id));
  const parents = new Map(exams.map(e => [String(e.id), e.category_id]));
  const paths = exams.map(e => examSlug(e).toLowerCase());
  const kitPaths = kits.map(k => (k.slug || k.id).toLowerCase());
  const missing = new Set<string>();
  const mismatched = new Set<string>();
  for (const kit of kits) {
    if (!kit.exam_id) continue;
    const id = String(kit.exam_id);
    // These two public products have no active exam in the Dec 30 tree.
    // Keep their product URLs without synthesizing a new exam page.
    if (!parents.has(id)) {
      if ((id === "1001" && kit.id === "rajasthan-cet-2026-bundle") ||
          (id === "6106" && kit.id === "ncb-cdr-02-5-full-mock-tests-bundle")) continue;
      missing.add(id);
    }
    else if (kit.category && parents.get(id) !== kit.category) mismatched.add(id);
  }
  return {
    missingExams: missing.size,
    categoryMismatches: mismatched.size,
    orphanExams: exams.filter(e => !groups.has(e.category_id)).length,
    duplicateCategories: categories.length - groups.size,
    duplicateExamIds: exams.length - parents.size,
    duplicateExamPaths: paths.length - new Set(paths).size,
    duplicateKitPaths: kitPaths.length - new Set(kitPaths).size,
  };
}
