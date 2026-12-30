import type { Exam, StudyKit } from "./store-types";

// Some public kits reference an exam absent from the directory. Keep those
// groups reachable with a stable, collision-free URL until the directory exists.
export function catalogExamForRoute(param: string, courses: StudyKit[]): Exam | undefined {
  const match = /^(?:exam-)?(\d+)$/.exec(param);
  if (!match) return undefined;
  const kits = courses.filter(c => c.is_active !== false && String(c.exam_id) === match[1]);
  if (!kits.length) return undefined;
  const first = kits[0];
  const name = first.title.split(/\s*[:–—]\s*/)[0].trim();
  return {
    id: match[1], slug: `exam-${match[1]}`, name, short_name: name,
    category_id: first.category || "", category_name: first.category_label,
    board: first.exam_board || "", description: "", status: "expected",
    priority: 0, is_active: true, course_ids: kits.map(c => c.id),
    created_at: first.created_at, updated_at: first.updated_at,
  };
}
