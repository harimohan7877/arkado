import { capPageLifetime } from "./page-lifetime";
import {getPublicExamDirectory} from "./exam-directory";
import { cache } from "react";
import type { StudyKit } from "@/lib/store-types";
import type { Category, Exam } from "@/lib/store-types";
import { examSlug, findExamBySlug } from "@/lib/exam-slug";
import { readPublicProduct, getPublicCatalog, isFallbackCatalog, readStorefrontSettings } from "@/lib/store-data";
import {
  DEFAULT_SETTINGS,
  getFestivalOffer,
  activeSalePercent,
} from "@/lib/default-settings";

export { examSlug, findExamBySlug };

/** Canonical public origin of the storefront. Server-safe. */
export function getSiteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  return "https://www.arkado.store";
}

/** Server-side fetch of the public course catalog. Never throws. */
export async function fetchCoursesServer(): Promise<StudyKit[]> {
  try {
    const data = await getPublicCatalog();
    if (!data.length || isFallbackCatalog(data)) await capPageLifetime(300);
    return data.filter(c => c.is_active) as StudyKit[];
  } catch {
    return [];
  }
}

/**
 * Fast single-course lookup for crawlers and page renders.
 * Queries ONE Supabase row by exact id (no 2.5MB catalog download).
 * Falls back to the full catalog scan for slug aliases only — exam ids
 * must NOT resolve to a course (see findCourseById).
 * Cached per-request so generateMetadata + page share one lookup.
 */
export const fetchSingleCourseServer = cache(
  async (id: string): Promise<StudyKit | undefined> => {
    const product = await readPublicProduct(id);
    if (product !== null) return product as StudyKit | undefined;
    // Fallback: slug aliases need the full catalog scan. (Exam ids are
    // deliberately NOT resolved here — see findCourseById.)
    const courses = await getPublicCatalog() as StudyKit[];
    const course = findCourseById(courses.filter((course) => course.is_active !== false), id);
    if (!course && isFallbackCatalog(courses)) throw new Error("Kit lookup temporarily unavailable");
    return course;
  }
);

/** Server-side fetch of public categories. Never throws. */
export async function fetchCategoriesServer(): Promise<Category[]> {
  try {
    return (await getPublicExamDirectory()).categories;
  } catch {
    return [];
  }
}

/** Server-side fetch of all active exams (across categories). Never throws. */
export async function fetchExamsServer(): Promise<Exam[]> {
  try {
    return (await getPublicExamDirectory()).exams;
  } catch {
    return [];
  }
}

/** Match an exam by slug or id (mirrors client-side lookup). */
export function findExamById<T extends Pick<Exam, "slug" | "id">>(exams: T[], id: string): T | undefined {
  // Legacy numeric links identify an exam, never another exam's numeric slug.
  if (/^\d+$/.test(id)) return exams.find(e => String(e.id) === id);
  const clean = id.toLowerCase().trim();
  return (
    exams.find((e) => e.slug === id || e.id === id) ||
    exams.find((e) => e.slug?.toLowerCase() === clean || String(e.id).toLowerCase() === clean)
  );
}

/** Match a course by its OWN slug or id only. An exam id must NOT resolve
 * to a course: /course/<exam-id> has to fall through to the exam-hub
 * redirect in app/course/[id]/page.tsx (ticket 08). Previously the
 * exam_id equality + fuzzy exam_id match returned the first kit of the
 * exam (e.g. /course/5004 served the MTS Maths book with Maths JSON-LD
 * and canonical, HTTP 200, instead of redirecting to /exams/ssc-mts). */
export function findCourseById(
  courses: StudyKit[],
  id: string
): StudyKit | undefined {
  const clean = id.toLowerCase().trim();
  return (
    courses.find((c) => c.slug === id || c.id === id) ||
    courses.find((c) => c.slug?.toLowerCase() === clean || String(c.id).toLowerCase() === clean)
  );
}

/** Build an absolute URL for an image path that may be relative. */
export function absoluteImageUrl(path: string | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${getSiteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Current data often stores the English label in parentheses after Hindi. */
export function englishCategoryName(name: string): string {
  if (!/[\u0900-\u097f]/.test(name)) return name;
  const english = name.match(/\(([^()]*[A-Za-z][^()]*)\)\s*$/)?.[1]?.trim();
  return english && !/[\u0900-\u097f]/.test(english) ? english : name;
}

export function unbrandedTitle(title: string): string {
  return title.replace(/(?:\s*[|—–-]\s*Arkado)+\s*$/i, "").trim();
}

/** Trim text to a meta-description friendly length. */
export function toMetaDescription(text: string, maxLen = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Active site-wide discount %, or 0 when no sale is running. Never throws.
 */
export async function fetchSalePctServer(): Promise<number> {
  try {
    const settings = await readStorefrontSettings<typeof DEFAULT_SETTINGS | null>(null);
    if (!settings) {
      await capPageLifetime(300);
      return 0;
    }
    const offer = getFestivalOffer(settings);
    const pct = activeSalePercent(offer);
    if (pct && offer.sale_ends_at) {
      await capPageLifetime((Date.parse(offer.sale_ends_at) - Date.now()) / 1000);
    }
    return pct;
  } catch {
    return 0;
  }
}

export { applySale as applySaleServer } from "@/lib/default-settings";
