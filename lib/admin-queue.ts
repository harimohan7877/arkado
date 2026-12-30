export type CourseIssue = "all" | "drive" | "sample" | "cover" | "demo";
export const issueNames = {
  all: "सभी किट",
  drive: "डिलीवरी लिंक बाकी",
  sample: "PDF नमूना बाकी",
  cover: "कवर बाकी",
  demo: "डेमो मिलान बाकी",
};
import { validResourceLink, validSample } from "./student-ui";
import { reviewedKitMockPath } from "./free-mocks/library";
type Candidate = {
  is_active?: boolean;
  drive_url?: unknown;
  sample_pdf_url?: unknown;
  cover_image?: unknown;
  demo_html_mock_enabled?: boolean;
};
export function hasIssue(c: Candidate, issue: CourseIssue) {
  if (issue === "all") return true;
  if (c.is_active === false) return false;
  if (issue === "cover") return !String(c.cover_image || "").trim();
  if (issue === "demo") return !!c.demo_html_mock_enabled && !reviewedKitMockPath({ ...c });
  if (issue === "drive") return !validResourceLink(String(c.drive_url || ""));
  return !validSample(String(c.sample_pdf_url || ""));
}
export function oldestFirst(a: { created_at?: unknown }, b: { created_at?: unknown }) {
  const time = (x: unknown) => Date.parse(String(x || ""));
  const first = time(a.created_at),
    second = time(b.created_at);
  return (
    (Number.isFinite(first) ? first : Infinity) - (Number.isFinite(second) ? second : Infinity) || 0
  );
}
export function ageMinutes(value: unknown, now: number) {
  const t = Date.parse(String(value || ""));
  return Number.isFinite(t) && t <= now ? Math.floor((now - t) / 60000) : null;
}
export function queueAge(min: number | null) {
  if (min === null) return "समय उपलब्ध नहीं";
  return min >= 60 ? `${Math.floor(min / 60)} घंटे ${min % 60} मिनट पहले` : `${min} मिनट पहले`;
}
