import { examResources } from "./exam-resources";
import { validSample } from "./student-ui";
import type { StudyKit } from "./store-types";

export const examForMock: Record<string, string> = {
  "ssc-cgl": "5001",
  "rrb-ntpc": "5101",
  "ibps-rrb-clerk": "5306",
  "rajasthan-cet": "1002", // Graduation only
};

export function practiceForExam(examId: string) {
  const id = Object.keys(examForMock).find(key => examForMock[key] === examId);
  return id ? `/free-mock-tests/${id}` : undefined;
}

export function publicSample(kit: Pick<StudyKit, "sample_pdf_url"> & Partial<Pick<StudyKit, "exam_id" | "is_active">>) {
  const url = examResources(kit).sample || kit.sample_pdf_url;
  if (!url || !validSample(url)) return;
  const {hostname, pathname} = new URL(url);
  if (hostname === "pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev" &&
      pathname.startsWith("/sample-pdfs/") && /\.pdf$/i.test(pathname)) return url;
  if (hostname === "drive.google.com" && pathname.startsWith("/file/d/")) return url;
}

export function recommendedKit(mock: { id: string; catalogue: string }, kits: StudyKit[]) {
  const exam = examForMock[mock.id];
  if (!exam) return;
  const kit = kits.find(k => k.is_active && String(k.exam_id) === exam &&
    k.slug && mock.catalogue === `/course/${k.slug}`);
  if (kit) return { title: kit.title, href: mock.catalogue, sample: publicSample(kit) };
}
