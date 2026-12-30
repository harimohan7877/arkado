import type { Exam, StudyKit } from "./store-types";
import routeKits from "../data/exam-route-kit-ids.json";

const kitGroups: Record<string, string[]> = routeKits;
export function kitExamId(kit: { id: string; exam_id?: unknown }): string {
  if (kit.exam_id != null && String(kit.exam_id).trim()) return String(kit.exam_id);
  return Object.keys(kitGroups).find(id => kitGroups[id].includes(kit.id)) || "";
}

// Public catalog groups missing from the exam directory. These aliases keep
// bookmarked numeric URLs and the kit links on one stable canonical page.
const missingGroups: Record<string, { slug: string; name: string; board: string; category: string }> = {
  "8517": {
    slug: "oicl-ao-generalist-8517",
    name: "OICL AO (Administrative Officer Scale-I) Generalist 2026-27",
    board: "OICL",
    category: "banking",
  },
  "8518": {
    slug: "rrb-junior-translator-hindi-8518",
    name: "RRB Junior Translator (Hindi)",
    board: "RRB",
    category: "railways",
  },
  "8519": {
    slug: "rrb-staff-welfare-inspector-8519",
    name: "RRB Staff & Welfare Inspector",
    board: "RRB",
    category: "railways",
  },
  "8520": {
    slug: "rrb-lab-assistant-grade-iii-8520",
    name: "RRB Lab Assistant Grade III",
    board: "RRB",
    category: "railways",
  },
};

export function missingGroupId(param: string) {
  if (missingGroups[param]) return param;
  return Object.keys(missingGroups).find(id => missingGroups[id].slug === param);
}

// Some public kits reference an exam absent from the directory. Keep those
// groups reachable with a stable, collision-free URL until the directory exists.
export function catalogExamForRoute(param: string, courses: StudyKit[]): Exam | undefined {
  const id = missingGroupId(param) || /^(?:exam-)?(\d+)$/.exec(param)?.[1];
  if (!id) return undefined;
  const group = missingGroups[id];
  const kits = courses.filter(c => c.is_active !== false && kitExamId(c) === id);
  if (group) return {
    id, slug: group.slug, name: group.name, short_name: group.name,
    category_id: group.category, board: group.board, description: "",
    status: "expected", priority: 0, is_active: true, course_ids: kits.map(c => c.id),
    created_at: kits[0]?.created_at || "", updated_at: kits[0]?.updated_at || "",
  };
  if (!kits.length) return undefined;
  const first = kits[0];
  const name = first.title.split(/\s*[:–—]\s*/)[0].trim();
  return {
    id, slug: `exam-${id}`, name, short_name: name,
    category_id: first.category || "", category_name: first.category_label,
    board: first.exam_board || "", description: "", status: "expected",
    priority: 0, is_active: true, course_ids: kits.map(c => c.id),
    created_at: first.created_at, updated_at: first.updated_at,
  };
}
