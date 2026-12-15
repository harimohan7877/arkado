import type { Course } from "./store-types";
import { kitText, matchesNormalized, exactWords } from "./discovery";
type RecordRow = Partial<Course>;
const cache = new WeakMap<RecordRow[], ReturnType<typeof build>>();
function build(catalogue: RecordRow[]) {
  const all = catalogue
    .filter((c) => c.is_active)
    .sort(
      (a, b) => (a.priority || 0) - (b.priority || 0) || String(a.id).localeCompare(String(b.id))
    );
  const exams = new Map<string, RecordRow[]>(),
    ids = new Map<string, RecordRow>();
  for (const c of all) {
    ids.set(String(c.id), c);
    if (c.exam_id == null) continue;
    const key = String(c.exam_id);
    let group = exams.get(key);
    if (!group) {
      group = [];
      exams.set(key, group);
    }
    group.push(c);
  }
  let text: string[] | undefined;
  const groups = new Map<string, number[]>();
  function prepare() {
    text = all.map((c, i) => {
      const value = kitText(c);
      for (const word of new Set(value.split(" "))) {
        if (!exactWords.has(word)) continue;
        const group = groups.get(word) ?? [];
        group.push(i);
        groups.set(word, group);
      }
      return value;
    });
    return text;
  }
  return {
    shelf(exam: string | null, recent: string[]) {
      return exam ? exams.get(exam) || [] : recent.flatMap((id) => ids.get(id) ?? []);
    },
    find(terms: string[]) {
      if (!terms.length) return all;
      const records = text ?? prepare();
      const exact = terms.filter((term) => exactWords.has(term));
      if (exact.length) {
        const best = exact
          .map((term) => groups.get(term) ?? [])
          .sort((a, b) => a.length - b.length)[0];
        return best.filter((i) => matchesNormalized(records[i], terms)).map((i) => all[i]);
      }
      return all.filter((_, i) => matchesNormalized(records[i], terms));
    },
  };
}
export function getSearchIndex(catalogue: RecordRow[]) {
  const existing = cache.get(catalogue);
  if (existing) return existing;
  const created = build(catalogue);
  cache.set(catalogue, created);
  return created;
}
