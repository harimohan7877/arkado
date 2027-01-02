import { getHeroReadyIds } from "@/lib/hero-delivery";
import { pickDailyHeroSix } from "@/lib/hero-rotation";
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
  const readyIds = await getHeroReadyIds();
  const focusScore = (c: { id?: string; slug?: string; category?: string; category_id?: string }) => {
    const ready = c.id && readyIds.has(c.id) ? 100 : 0;
    const cat = String(c.category || c.category_id || "").toLowerCase();
    const key = String(c.slug || c.id || "").toLowerCase();
    const focus =
      cat === "railways" || /^(rrb|railway)/.test(key)
        ? 50
        : cat === "rajasthan" || /^(rajasthan|rpsc|rssb|rsmssb|reet|riico)/.test(key)
          ? 45
          : cat === "ssc" || /^ssc-/.test(key)
            ? 45
            : cat === "banking" || /^(sbi|ibps|rbi|nabard|lic-aao)/.test(key)
              ? 40
              : 0;
    return ready + focus;
  };
  const withReady = <T extends { id: string }>(list: T[]) =>
    list.map((c) => ({ ...c, delivery_ready: readyIds.has(c.id) }));
  const today = istDate();
  const eligible = scheduleDates(reviewedCalendar, today).filter(
    (e) => daysTo(e.start, today) <= 30
  );
  const candidates = rankCalendar(eligible, data.courses, today);
  const activeKits = new Map(data.courses.map((c) => [c.id, String(c.exam_id)]));
  const dates = eligible.map((e) =>
    activeKits.get(e.kitId) === e.examId
      ? { ...e, deliveryReady: readyIds.has(e.kitId) }
      : { ...e, ready: false, kitId: "", deliveryReady: false }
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
  const focusPool = [...data.courses].sort((a, b) => focusScore(b) - focusScore(a));
  const curated = distinctExams(
    [
      ...data.featured.filter((c) => !managed.has(c.id)),
      ...focusPool.filter((c) => focusScore(c) >= 140),
    ].sort((a, b) => focusScore(b) - focusScore(a)),
    10
  );
  const featuredIds = new Set([...curated.map((c) => c.id), ...managed]);
  const featuredExams = new Set(
    [...curated, ...candidates.map((row) => row.kit)].map((c) => String(c.exam_id))
  );
  const uniqueNew = distinctExams(
    data.newArrivals
      .filter((c) => !featuredIds.has(c.id) && !featuredExams.has(String(c.exam_id)))
      .sort((a, b) => focusScore(b) - focusScore(a) || priority(a.exam_id) - priority(b.exam_id)),
    10
  );
  const cards = distinctExams(
    focusPool.filter((c) => !featuredIds.has(c.id)),
    8
  );
  const examDays: Record<string, number> = {};
  for (const entry of scheduleDates(reviewedCalendar, today)) {
    const d = daysTo(entry.start, today);
    if (d >= 0 && (!Object.hasOwn(examDays, entry.examId) || d < examDays[entry.examId])) {
      examDays[entry.examId] = d;
    }
  }
  const heroKits = pickDailyHeroSix(data.courses, readyIds, examDays, today, 6);
  return (
    <HomeClient
      calendar={{ today, dates, candidates: withReady(candidates.map(({ kit }) => kit)) }}
      heroKits={heroKits}
      practice={FREE_MOCKS.map(practiceInfo)}
      courses={withReady(cards.length ? cards : data.courses.slice(0, 8))}
      total={data.courses.length}
      pinned={withReady(pinned)}
      index={[...examNames].sort((a, b) => a[1].localeCompare(b[1]))}
      featured={withReady(curated)}
      newArrivals={withReady(uniqueNew)}
      categories={data.categories}
      settings={data.settings}
    />
  );
}
