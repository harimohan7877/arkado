import { kitLabel } from "./kit-label";
import { publicSample } from "./practice-links";
import type { StudyKit } from "./store-types";

type SampleKit = Pick<StudyKit, "exam_id" | "slug" | "id" | "title" | "is_active" | "sample_pdf_url">;

export function examSamples(examId: string, kits: SampleKit[]) {
  // The same exam preview is often attached to every subject kit.
  // Do not advertise a shared preview as a sample of one specific book.
  const samples = new Map<string, { url: string; title: string; kitHref?: string }>();
  for (const kit of kits) {
    if (!kit.is_active || String(kit.exam_id) !== examId) continue;
    const url = publicSample(kit);
    if (!url) continue;
    // Drive shares the same file with several view/permission parameters.
    // Keep the original working link including the resource key.
    const { origin, pathname } = new URL(url);
    const key = origin === "https://drive.google.com"
      ? origin + pathname.split("/")[3]
      : origin + pathname;
    if (samples.has(key)) {
      samples.set(key, { url: samples.get(key)!.url, title: "", kitHref: undefined });
      continue;
    }
    const path = kit.slug || String(kit.id);
    samples.set(key, {
      url,
      title: kitLabel(kit.title),
      kitHref: /^[a-z0-9_-]+$/i.test(path) ? `/course/${path}` : undefined,
    });
  }
  return Array.from(samples.values());
}
