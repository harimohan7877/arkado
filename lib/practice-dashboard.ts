import { mockVersion, restoreAttempt, type Summary } from "./study-progress";
import type { FreeMock } from "./free-mocks/scoring";
const examIds: Record<string, string> = {
  "ssc-cgl": "5001",
  "rrb-ntpc": "5101",
  "ibps-rrb-clerk": "5306",
  "rajasthan-cet": "1002",
};
export function practiceInfo(m: FreeMock) {
  return {
    id: m.id,
    name: m.name,
    minutes: m.minutes,
    group: m.group,
    count: m.questions.length,
    version: mockVersion(m),
    examId: examIds[m.id] ?? "",
  };
}
export type Practice = ReturnType<typeof practiceInfo>;
export function accuracy(correct: number, incorrect: number) {
  return correct + incorrect ? Math.round((100 * correct) / (correct + incorrect)) : undefined;
}
export function progressFor(m: Practice, attempt: unknown, score: Summary | null, now: number) {
  const saved = restoreAttempt(attempt, m.count, m.version);
  return {
    deadline: saved?.deadline,
    active: !!saved && saved.deadline > now,
    score:
      score &&
      (!score.version || score.version === m.version) &&
      Number.isFinite(score.score) &&
      Number.isFinite(score.maximum) &&
      score.maximum > 0
        ? score
        : null,
  };
}
export function recommend(mocks: Practice[], exam: string, active: Set<string>, group: string,
  favourites: readonly string[] = [], completed: ReadonlySet<string> = new Set()) {
  return mocks
    .filter((m) => !group || m.group === group)
    .sort((a, b) => {
      const priority = (m: Practice) =>
        Number(!!exam && m.examId === exam) * 8 + Number(active.has(m.id)) * 4 +
        Number(favourites.includes(m.examId)) * 2 + Number(!completed.has(m.id));
      return priority(b) - priority(a);
    })
    .slice(0, 3);
}

export const pinLimit = 6;
export function pinnedExams(value: unknown, index: [string, string][]) {
  if (!Array.isArray(value)) return [];
  const ids = new Set(index.map(([id]) => id));
  return Array.from(new Set(value.filter((id): id is string => typeof id === "string" && ids.has(id)))).slice(0, pinLimit);
}
