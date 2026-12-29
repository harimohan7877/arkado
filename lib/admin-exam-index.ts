// Only public identifiers and exam labels from the already-open admin catalog.
// Neither order data nor the original course objects are retained here.
export type ExamIndex = ReadonlyMap<string, { id: string; name: string }>;
type Identifier = string | number;
function key(value: Identifier) {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

export function indexExams(
  courses: { id: Identifier; exam_id: Identifier }[],
  exams: { id: Identifier; name: string }[]
): ExamIndex {
  const names = new Map<string, string>();
  for (const exam of exams) {
    const id = key(exam?.id);
    if (!id) continue;
    const name = typeof exam.name === "string" ? exam.name.trim() : "";
    names.set(id, names.has(id) && names.get(id) !== name ? "" : name);
  }
  const seen = new Set<string>();
  const result = new Map<string, { id: string; name: string }>();
  for (const kit of courses) {
    const kitId = key(kit?.id);
    if (!kitId) continue;
    if (seen.has(kitId)) {
      result.delete(kitId);
      continue;
    }
    seen.add(kitId);
    const id = key(kit.exam_id);
    const name = names.get(id);
    if (name) result.set(kitId, { id, name });
  }
  return result;
}

let current: ExamIndex | undefined;
let revision = 0;
const listeners = new Set<() => void>();
export const getExamIndex = () => current;
export function subscribeExamIndex(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function startExamIndex() {
  const request = ++revision;
  current = undefined;
  listeners.forEach(fn => fn());
  return (...args: Parameters<typeof indexExams>) => {
    if (request !== revision || typeof window === "undefined") return;
    current = indexExams(...args);
    listeners.forEach(fn => fn());
  };
}
