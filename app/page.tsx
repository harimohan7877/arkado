import { reviewedCalendar } from "@/lib/calendar-data";
import {
  dailyOrder,
  distinctExams,
  istDate,
  scheduleDates,
  rankCalendar,
  daysTo,
} from "@/lib/exam-calendar";
import { practiceInfo } from "@/lib/practice-dashboard";
import type { Metadata } from "next";
import { FREE_MOCKS } from "@/lib/free-mocks";
import HomeClient from "@/components/HomeClient";
import { getHomeData } from "@/lib/home-data";
import { DEFAULT_SETTINGS } from "@/lib/default-settings";
import { getSiteUrl, toMetaDescription } from "@/lib/seo";

/**
 * Homepage — async Server Component.
 *
 * All public datasets (courses, featured, new arrivals, categories,
 * settings) are fetched ONCE on the server in a single parallel batch and
 * rendered into the HTML. A fresh phone visit no longer waits for the JS
 * bundle + 6 client-side API round trips before seeing content.
 *
 * ISR: the rendered page is cached at the edge for 15 minutes between revalidations.
 * Admin-panel edits (new course, featured picks, settings) still go live
 * immediately via on-demand revalidation, without any manual rebuild.
 */
export const revalidate = 900;

/** Keyword-rich homepage metadata — the fallback layout title was too generic. */
export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const title = "Arkado — SSC, UPSC, Railway & State Exam Notes, MCQs and Mock Tests";
  const description = toMetaDescription(
    "All-India competitive exam study material: pattern-decoded notes, MCQ books and mock tests for SSC, UPSC, Railway, Police, Teaching and State exams."
  );
  return {
    title,
    description,
    alternates: { canonical: `${siteUrl}/` },
    openGraph: {
      type: "website",
      siteName: "Arkado",
      title,
      description,
      url: siteUrl,
      images: [{ url: "/logos/arkado_wordmark_1.webp", width: 1376, height: 768, alt: "Arkado" }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/logos/arkado_wordmark_1.webp"] },
  };
}

export default async function HomePage() {
  let data;
  try {
    data = await getHomeData();
  } catch (err) {
    console.error("[homepage] getHomeData failed:", err);
    data = {
      courses: [],
      featured: [],
      newArrivals: [],
      categories: [],
      settings: DEFAULT_SETTINGS,
    };
  }

  const config = data.settings?.homepage?.discovery_hero;
  const today = istDate();
  const eligible = scheduleDates(reviewedCalendar, today).filter(
    (e) => daysTo(e.start, today) <= 30
  );
  const candidates = rankCalendar(eligible, data.courses, today);
  const activeKits = new Map(data.courses.map((c) => [c.id, String(c.exam_id)]));
  const dates = eligible.map((e) =>
    activeKits.get(e.kitId) === e.examId ? e : { ...e, ready: false, kitId: "" }
  );
  const order = new Map<string, number>();
  for (const row of dailyOrder(eligible, today)) {
    if (row.ready && !order.has(row.examId)) order.set(row.examId, order.size);
  }
  const priority = (exam: unknown) => order.get(String(exam)) ?? Infinity;
  const picks = new Set(
    [config?.sample_course, ...(config?.upcoming_ids || "").split(",")]
      .map((value) => value?.trim())
      .filter(Boolean)
  );
  const examNames = new Map<string, string>();
  if (config?.personal !== false) {
    for (const c of data.courses) {
      if (c.exam_id && !examNames.has(String(c.exam_id))) {
        const name = c.title.split(/\s*[:：]|\s+[—-]\s+/)[0].trim();
        if (name) examNames.set(String(c.exam_id), name);
      }
    }
  }
  const pinned = data.courses.filter((c) => picks.has(c.id) || picks.has(c.slug));
  const managed = new Set(reviewedCalendar.filter((e) => e.kitId && e.ready).map((e) => e.kitId));
  const curated = distinctExams(
    data.featured.filter((c) => !managed.has(c.id)),
    10
  );
  const featuredIds = new Set([...curated.map((c) => c.id), ...managed]);
  const featuredExams = new Set(
    [...curated, ...candidates.map((row) => row.kit)].map((c) => String(c.exam_id))
  );
  const uniqueNew = distinctExams(
    data.newArrivals
      .filter((c) => !featuredIds.has(c.id) && !featuredExams.has(String(c.exam_id)))
      .sort((a, b) => priority(a.exam_id) - priority(b.exam_id)),
    10
  );
  const cards = distinctExams(
    data.courses.filter((c) => !featuredIds.has(c.id)),
    8
  );
  return (
    <HomeClient
      calendar={{ today, dates, candidates: candidates.map(({ kit }) => kit) }}
      practice={FREE_MOCKS.map(practiceInfo)}
      courses={cards.length ? cards : data.courses.slice(0, 8)}
      total={data.courses.length}
      pinned={pinned}
      index={[...examNames].sort((a, b) => a[1].localeCompare(b[1]))}
      featured={curated}
      newArrivals={uniqueNew}
      categories={data.categories}
      settings={data.settings}
    />
  );
}
