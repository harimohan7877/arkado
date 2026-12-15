/**
 * home-data.ts — Server-side data loader for the public homepage.
 *
 * Single source of truth for the homepage's public datasets. Used by:
 *  - app/page.tsx (async Server Component) — renders HTML with data already in it,
 *    so first paint on a phone doesn't wait for 6 client-side API round trips.
 *  - app/api/courses/route.ts — the public API branches (featured / new_arrivals /
 *    slider) delegate to the same functions, so API and SSR can never drift apart.
 *
 * Everything here runs on the server only. Never import from client components.
 */

import { getPublicCatalog, getStoreData, readStorefrontSettings } from "@/lib/store-data";
import { DEFAULT_SETTINGS } from "@/lib/default-settings";
import { withCurrentDeliveryCopy } from "@/lib/storefront-copy";
import type { Settings } from "@/lib/store-types";

interface FeaturedStore {
  featured_exams?: any[];
  new_arrivals?: any[];
}

/** Strip admin-only fields before anything reaches the browser. */
export function sanitizePublicCourse(course: any): any {
  if (!course || typeof course !== "object") return course;
  const { drive_url, promo_video_status, promo_video_url, ...safeCourse } = course;
  return safeCourse;
}

export function sanitizePublicCourses(courses: any[], isAdmin: boolean): any[] {
  if (isAdmin) return courses;
  return courses.map(sanitizePublicCourse);
}

async function loadAllCourses(): Promise<any[]> {
  return getPublicCatalog();
}

async function loadFeaturedConfig(): Promise<FeaturedStore> {
  return getStoreData<FeaturedStore>("featured_exams", "data/featured_exams.json", {
    featured_exams: [],
    new_arrivals: [],
  });
}

function matchFeaturedItem(allCourses: any[], featItem: any): any | undefined {
  return (
    allCourses.find((c) => c.id === featItem.id || c.slug === featItem.id) ||
    allCourses.find((c) => c.is_active && String(c.exam_id) === String(featItem.id)) ||
    allCourses.find(
      (c) => featItem.name && c.title?.trim().toLowerCase() === featItem.name.trim().toLowerCase()
    )
  );
}

/** Homepage "Featured Bundles" list — curated admin picks + is_featured fallback. */
export function buildFeaturedCourses(
  allCourses: any[],
  featuredConfig: FeaturedStore,
  includeInactive = false,
  isAdmin = false
): any[] {
  const configList = Array.isArray(featuredConfig.featured_exams) ? featuredConfig.featured_exams : [];
  const result: any[] = [];
  const usedIds = new Set<string>();

  for (const featItem of configList) {
    const matched = matchFeaturedItem(allCourses, featItem);
    if (matched && (includeInactive || matched.is_active) && !usedIds.has(matched.id)) {
      result.push({
        ...matched,
        is_active: matched.is_active,
        is_featured: true,
        featured_priority: featItem.priority || result.length + 1,
      });
      usedIds.add(matched.id);
    }
  }

  for (const c of allCourses) {
    if ((includeInactive || c.is_active) && c.is_featured && !usedIds.has(c.id)) {
      result.push(c);
      usedIds.add(c.id);
    }
  }

  if (result.length === 0) {
    return sanitizePublicCourses(
      allCourses.filter((c) => c.is_active).slice(0, 4),
      isAdmin
    );
  }

  result.sort((a, b) => (a.featured_priority || 99) - (b.featured_priority || 99));
  return sanitizePublicCourses(result, isAdmin);
}

/** Homepage "New Arrivals" list — curated admin picks + is_new_arrival fallback. */
export function buildNewArrivalCourses(
  allCourses: any[],
  featuredConfig: FeaturedStore,
  includeInactive = false,
  isAdmin = false
): any[] {
  const configList = Array.isArray(featuredConfig.new_arrivals) ? featuredConfig.new_arrivals : [];
  const result: any[] = [];
  const usedIds = new Set<string>();

  for (const arrItem of configList) {
    const matched = matchFeaturedItem(allCourses, arrItem);
    if (matched && (includeInactive || matched.is_active) && !usedIds.has(matched.id)) {
      result.push({
        ...matched,
        is_active: matched.is_active,
        is_new_arrival: true,
        new_arrival_priority: arrItem.priority || result.length + 1,
      });
      usedIds.add(matched.id);
    }
  }

  for (const c of allCourses) {
    if ((includeInactive || c.is_active) && c.is_new_arrival && !usedIds.has(c.id)) {
      result.push(c);
      usedIds.add(c.id);
    }
  }

  if (result.length === 0) {
    // Auto-fallback: most recently updated products first.
    // This keeps New Arrivals fresh forever — no manual curation needed,
    // and the section can never go stale again.
    const recent = allCourses
      .filter((c) => includeInactive || c.is_active)
      .sort(
        (a, b) =>
          new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime()
      )
      .slice(0, 12);
    if (recent.length > 0) {
      return sanitizePublicCourses(recent, isAdmin);
    }
    return sanitizePublicCourses(
      allCourses.filter((c) => c.is_active).slice(0, 4),
      isAdmin
    );
  }

  result.sort((a, b) => (a.new_arrival_priority || 99) - (b.new_arrival_priority || 99));
  return sanitizePublicCourses(result, isAdmin);
}

/** Homepage hero slider courses. */
export function buildSliderCourses(
  allCourses: any[],
  includeInactive = false,
  isAdmin = false
): any[] {
  let sliderList = allCourses.filter((c) => (includeInactive || c.is_active) && c.show_in_slider);
  if (sliderList.length === 0) {
    sliderList = allCourses.filter((c) => c.is_active).slice(0, 4);
  }
  return sanitizePublicCourses(sliderList, isAdmin);
}

/** All public courses, priority-sorted (the "All Bundles" grid). */
export function buildPublicCourses(
  allCourses: any[],
  includeInactive = false,
  isAdmin = false
): any[] {
  let finalCourses = allCourses;
  if (!includeInactive) {
    finalCourses = finalCourses.filter((c) => c.is_active);
  }
  const sorted = [...finalCourses].sort((a, b) => (a.priority || 0) - (b.priority || 0));
  return sanitizePublicCourses(sorted, isAdmin);
}

// CourseCards and the search hero only need a card summary. Full syllabi and
// CBT links are rendered on the individual kit page.
export function summarizeHomeCourse(course: any) {
  const {
    id, is_active, exam_id, category_id, slug, title, short_description, subjects, badge,
    original_price, price, discount_percent, pages_count, format, language,
    cover_image, sample_pdf_url, bundle_items, cbt_paper_code, demo_html_mock_enabled, demo_html_mock_url, verified_demo_html_mock_url,
  } = course;
  return {
    id, is_active, exam_id: String(exam_id ?? ""), category_id, slug, title, short_description, subjects, badge,
    original_price, price, discount_percent, pages_count, format, language,
    cover_image, sample_pdf_url, bundle_items, cbt_paper_code,
    ...(demo_html_mock_enabled ? {demo_html_mock_enabled,demo_html_mock_url,verified_demo_html_mock_url}:{}),
  };
}

/** Public category list — same lightweight formatting as /api/categories?scope=public. */
export async function getPublicCategories(): Promise<any[]> {
  const categories = await getStoreData<any[]>("categories", "data/categories.json", []);
  const active = categories.filter((c) => c.is_active === true);
  active.sort((a, b) => (a.priority || 0) - (b.priority || 0));
  return active.map((c) => {
    const boards = (c.boards || []).filter((b: any) => b.is_active);
    const activeExams = boards.flatMap((b: any) =>
      (b.exams || []).filter((e: any) => e.is_active)
    );
    return {
      id: c.id,
      name: c.name,
      name_hi: c.name_hi || c.name,
      icon: c.icon || "📁",
      logo_url: c.logo_url || "",
      color: c.color || "bg-amber-600",
      priority: c.priority,
      is_active: c.is_active,
      state_or_group: c.state_or_group,
      exam_ids: c.boards?.length ? activeExams.map((e: any) => e.id) : c.exam_ids || [],
      exam_count: c.boards?.length ? activeExams.length : (c.exam_ids || []).length,
      viral_names: c.viral_names || [],
      sub_preview: c.sub_preview || "",
      description: c.description || "",
      boards: [],
    };
  });
}

/** Public settings with defaults fallback. */
export async function getPublicSettings(): Promise<Settings> {
  try {
    const data = await readStorefrontSettings(DEFAULT_SETTINGS as unknown as Settings);
    return withCurrentDeliveryCopy(data || DEFAULT_SETTINGS as unknown as Settings);
  } catch {
    return withCurrentDeliveryCopy(DEFAULT_SETTINGS as unknown as Settings);
  }
}

export interface HomeData {
  courses: any[];
  featured: any[];
  newArrivals: any[];
  categories: any[];
  settings: any;
}

/**
 * Fetch every homepage dataset in parallel, in ONE server-side batch.
 * Replaces 6 client-side API round trips (4 of which re-read the same
 * courses table) on every fresh page load.
 */
export async function getHomeData(): Promise<HomeData> {
  const [allCourses, featuredConfig, categories, settings] = await Promise.all([
    loadAllCourses(),
    loadFeaturedConfig(),
    getPublicCategories(),
    getPublicSettings(),
  ]);

  const [courses, featured, newArrivals] = await Promise.all([
    Promise.resolve(buildPublicCourses(allCourses)),
    Promise.resolve(buildFeaturedCourses(allCourses, featuredConfig)),
    Promise.resolve(buildNewArrivalCourses(allCourses, featuredConfig)),
  ]);

  return {
    courses: courses.map(summarizeHomeCourse),
    featured: featured.map(summarizeHomeCourse),
    newArrivals: newArrivals.map(summarizeHomeCourse),
    categories,
    settings,
  };
}
