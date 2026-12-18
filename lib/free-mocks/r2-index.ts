// Server-only index. Never ship the entire library with an individual card.
import files from "@/data/r2-practice.json";
import legacy from "@/data/checked-legacy-practice.json";
import { mockOrigin, publicMockPath } from "./library";

export const r2Practice = files.map(({file, exams, title, language}) => ({
  href: mockOrigin + "/mock-tests/" + file, exams, title, language, terms: title, verified: false,
}));
export const checkedPractice = [...r2Practice, ...legacy.map(entry => ({
  ...entry, language: "", terms: entry.title, verified: false,
}))];
const byUrl = new Map(checkedPractice.map(entry => [entry.href, entry]));
export function checkedDemo(kit: Record<string, unknown>) {
  if (kit.is_active === false || kit.demo_html_mock_enabled !== true || kit.cbt_paper_code ||
      typeof kit.demo_html_mock_url !== "string") return;
  const href = publicMockPath(kit.demo_html_mock_url);
  if (!href) return;
  // The old HTET simulator is Level I only. CTET Paper 2 is science, not social studies.
  if (href.includes("/htet-20q") && !/^htet-(cdp|english|evs|hindi|maths)-/.test(String(kit.id))) return;
  if (href.includes("/ctet-paper-2-") && kit.id !== "ctet-science-1000-mcq-book") return;
  const match = byUrl.get(href);
  return match?.exams.includes(String(kit.exam_id)) ? match.href : undefined;
}
