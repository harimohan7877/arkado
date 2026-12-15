import { publicMockPath, reviewedKitMockPath } from "./library";

export interface VerifiedPaperCbt {
  title: string;
  href: string;
  language: "" | "en" | "hi" | "bilingual";
}

export type PaperCbtRegistry = Record<string, VerifiedPaperCbt>;

// An exam ID already separates exams such as NTPC Graduate and 12th Level.
// An explicit paper code separates stages that share the same exam ID.
export function paperCbtKey(examId: unknown, paperCode?: unknown): string | null {
  if (typeof examId !== "number" && typeof examId !== "string") return null;
  const exam = String(examId);
  if (!/^[a-z\d][a-z\d_-]{0,79}$/i.test(exam)) return null;
  if (paperCode === undefined || paperCode === null || paperCode === "") return `exam:${exam}`;
  if (typeof paperCode !== "string" || !/^[a-z\d][a-z\d_-]{0,63}$/.test(paperCode)) return null;
  return `exam:${exam}:${paperCode}`;
}

export function parsePaperCbt(value: unknown): VerifiedPaperCbt | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { title, href, language } = value as Partial<VerifiedPaperCbt>;
  const path = publicMockPath(href);
  if (!path || typeof title !== "string" || !title.trim() || title.trim().length > 140) return null;
  if (language !== "" && language !== "en" && language !== "hi" && language !== "bilingual") return null;
  return { title: title.trim(), href: path, language };
}

export function isPaperCbtKey(key: string): boolean {
  const [prefix, examId, paperCode, extra] = key.split(":");
  return prefix === "exam" && extra === undefined && key === paperCbtKey(examId, paperCode);
}

export function kitCbt(kit: Record<string, unknown>, registry?: PaperCbtRegistry) {
  if (kit.is_active === false) return { paper: null, subject: null };
  const key = paperCbtKey(kit.exam_id, kit.cbt_paper_code);
  const paper = key && registry && Object.hasOwn(registry, key) ? parsePaperCbt(registry[key]) : null;
  const subject = reviewedKitMockPath(kit);
  return { paper, subject: subject === paper?.href ? null : subject };
}

export function listPaperCbts(registry?: PaperCbtRegistry) {
  const entries = new Map<string, VerifiedPaperCbt>();
  for (const [key, value] of Object.entries(registry ?? {})) {
    const paper = parsePaperCbt(value);
    if (isPaperCbtKey(key) && paper && !entries.has(paper.href)) entries.set(paper.href, paper);
  }
  return [...entries.values()].sort((a, b) => a.title.localeCompare(b.title));
}

export function paginationNumbers(current: number, total: number): (number | "start-gap" | "end-gap")[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, 4, "end-gap", total];
  if (current >= total - 2) return [1, "start-gap", total - 3, total - 2, total - 1, total];
  return [1, "start-gap", current - 1, current, current + 1, "end-gap", total];
}
