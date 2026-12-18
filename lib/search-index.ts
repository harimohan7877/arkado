import type { StudyKit } from "./store-types";
import { kitText, matchesNormalized, exactWords, normalizeSearch } from "./discovery";
type RecordRow = Partial<StudyKit>;
const cache = new WeakMap<RecordRow[], ReturnType<typeof build>>();
function build(catalogue: RecordRow[]) {
  const all = catalogue
    .filter((c) => c.is_active)
    .sort(
      (a, b) => (a.priority || 0) - (b.priority || 0) || String(a.id).localeCompare(String(b.id))
    );
  const exams = new Map<string, RecordRow[]>(),
    ids = new Map<string, RecordRow>();
  const prices = new Map<string, number>();
  const titles = all.map((c) => normalizeSearch(c.title || ""));
  for (const c of all) {
    ids.set(String(c.id), c);
    if (c.exam_id == null) continue;
    const key = String(c.exam_id);
    if (typeof c.price === "number")
      prices.set(key, Math.min(c.price, prices.get(key) ?? Infinity));
    let group = exams.get(key);
    if (!group) {
      group = [];
      exams.set(key, group);
    }
    group.push(c);
  }
  let text: string[] | undefined;
  const pairs = new Map<string, number>();
  const groups = new Map<string, number[]>();
  function prepare() {
    text = all.map((c, i) => {
      const value = kitText(c);
      const words = new Set(value.split(" "));
      const first = titles[i].slice(0, 2);
      for (const pair of new Set([...words].map((word) => word.slice(0, 2)))) {
        if (/^[a-z0-9अ-हक़-य़०-९][a-z0-9\u0900-\u097f]$/u.test(pair))
          pairs.set(pair, (pairs.get(pair) ?? 0) + (pair === first ? 10 : 1));
      }
      for (const word of words) {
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
    prices,
    continuations(letter: string) {
      if (!text) prepare();
      return [...pairs]
        .filter(([prefix]) => prefix.startsWith(letter))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 4)
        .map(([prefix]) => prefix);
    },
    shelf(exam: string | null, recent: string[]) {
      return exam ? exams.get(exam) || [] : recent.flatMap((id) => ids.get(id) ?? []);
    },
    find(terms: string[]) {
      if (!terms.length) return all;
      const records = text ?? prepare();
      const exact = terms.filter((term) => exactWords.has(term));
      const candidates = exact.length
        ? exact.map((term) => groups.get(term) ?? []).sort((a, b) => a.length - b.length)[0]
        : undefined;
      const groupsByScore: RecordRow[][] = [[], [], [], []];
      const query = terms.join(" ");
      for (let j = 0; j < (candidates ?? all).length; j++) {
        const i = candidates ? candidates[j] : j;
        if (!matchesNormalized(records[i], terms)) continue;
        const title = titles[i];
        const score =
          title === query ? 0 : title.startsWith(query) ? 1 : title.includes(query) ? 2 : 3;
        groupsByScore[score].push(all[i]);
      }
      return groupsByScore.flat();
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
