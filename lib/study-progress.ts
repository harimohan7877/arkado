import type { FreeMock } from "./free-mocks/scoring";
export type Attempt = {
  deadline: number;
  current: number;
  answers: Record<number, number>;
  review: number[];
  version: string;
};
export type Summary = { accuracy?:number; version?:string; score: number; maximum: number; date: number };
export function mockVersion(mock: FreeMock) {
  const content = JSON.stringify(mock.questions);
  let hash = 0;
  for (let i = 0; i < content.length; i++) hash = (Math.imul(hash, 31) + content.charCodeAt(i)) | 0;
  return String(hash);
}
export function restoreAttempt(raw: unknown, total: number, version: string): Attempt | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Attempt;
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < total;
  if (
    a.version !== version ||
    !Number.isFinite(a.deadline) ||
    !valid(a.current) ||
    !Array.isArray(a.review) ||
    !a.review.every(valid) ||
    !a.answers ||
    typeof a.answers !== "object" ||
    Array.isArray(a.answers) ||
    !Object.entries(a.answers).every(
      ([n, v]) => valid(Number(n)) && Number.isInteger(v) && v >= 0 && v < 4
    )
  )
    return null;
  return a;
}
export function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem("arkado-study:" + key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function saveLocal(key: string, data: unknown) {
  try {
    if (data === null) localStorage.removeItem("arkado-study:" + key);
    else localStorage.setItem("arkado-study:" + key, JSON.stringify(data));
  } catch {
    /* Students can practice with browser storage disabled. */
  }
}
