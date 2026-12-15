import { cache } from "react";
import type { CourseBundle } from "@/lib/courses";
import type { Category, Exam } from "@/lib/store-types";
import { supabaseAdmin } from "@/lib/supabase";
import { examSlug, findExamBySlug } from "@/lib/exam-slug";
import { coverToR2, getPublicCatalog, getStoreData } from "@/lib/store-data";
import {
  DEFAULT_SETTINGS,
  getFestivalOffer,
  isFestivalSaleLive,
} from "@/lib/default-settings";

export { examSlug, findExamBySlug };

/** Canonical public origin of the storefront. Server-safe. */
export function getSiteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  return "https://www.arkado.store";
}

/** Server-side fetch of the public course catalog. Never throws. */
export async function fetchCoursesServer(): Promise<CourseBundle[]> {
  try {
    const data = await getPublicCatalog();
    return data.filter(c => c.is_active) as CourseBundle[];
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
  async (id: string): Promise<CourseBundle | undefined> => {
    try {
      const { data: p, error } = await supabaseAdmin
        .from("marketplace_products")
        .select(
          "id,title,description,sale_price,price,is_active,cover_image,drive_url,language,exam_name,group_name,type,pages"
        )
        .eq("id", id)
        .maybeSingle();
      if (!error && p) {
        if(p.is_active===false) return undefined;
        let meta: Record<string, unknown> = {};
        try {
          if (typeof p.description === "string" && /^[{\[]/.test(p.description.trim())) {
            meta = JSON.parse(p.description) as Record<string, unknown>;
          }
        } catch {}
        const m = meta as Record<string, string | number | boolean | undefined>;
        return {
          ...meta,
          id: p.id || m.id,
          title: p.title || m.title || "",
          price: p.sale_price ?? m.price ?? 99,
          original_price: p.price ?? m.original_price ?? 999,
          is_active: p.is_active ?? m.is_active ?? true,
          cover_image: coverToR2(p.cover_image || m.cover_image),
          drive_url: p.drive_url || m.drive_url || "",
          language: p.language || m.language || "हिन्दी (Hindi)",
          exam_board: p.exam_name || m.exam_board || "",
          category: p.group_name || m.category || "",
          badge: p.type || m.badge || "",
          pages_count: p.pages ? `${p.pages}+ Pages` : m.pages_count || "",
        } as unknown as CourseBundle;
      }
    } catch {}
    // Fallback: slug aliases need the full catalog scan. (Exam ids are
    // deliberately NOT resolved here — see findCourseById.)
    const courses = await getPublicCatalog() as CourseBundle[];
    return findCourseById(courses.filter((course) => course.is_active !== false), id);
  }
);

/** Server-side fetch of public categories. Never throws. */
export async function fetchCategoriesServer(): Promise<Category[]> {
  try {
    const res = await fetch(`${getSiteUrl()}/api/categories?scope=public`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Server-side fetch of all active exams (across categories). Never throws. */
export async function fetchExamsServer(): Promise<Exam[]> {
  try {
    // The server already has the category tree. Avoid a second HTTP request
    // and the price aggregation intended for the interactive directory.
    type Tree = Category & { boards?: { is_active: boolean; short_name?: string; name: string; board_id?: string; exams?: Exam[] }[] };
    const categories = await getStoreData<Tree[]>("categories", "data/categories.json", []);
    return categories.filter(c => c.is_active).flatMap(c =>
      (c.boards || []).filter(b => b.is_active).flatMap(b =>
        (b.exams || []).filter(e => e.is_active).map(e => ({
          ...e, id: String(e.id), category_id: c.id, category_name: c.name,
          board: b.short_name || b.name, board_id: b.board_id,
        }))
      )
    );
  } catch {
    return [];
  }
}

/** Match an exam by slug or id (mirrors client-side lookup). */
export function findExamById(exams: Exam[], id: string): Exam | undefined {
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
  courses: CourseBundle[],
  id: string
): CourseBundle | undefined {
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

/** Trim text to a meta-description friendly length. */
export function toMetaDescription(text: string, maxLen = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Active site-wide discount %, or 0 when no sale is running. Never throws.
 *
 * NOTE: this mirrors getSalePct() in lib/sale-pricing.ts (the sale engine,
 * single source of truth) because sale-pricing imports a "use client" module
 * (./store-hooks) and server code cannot import functions from it. If the
 * sale rules change, update both.
 */
export async function fetchSalePctServer(): Promise<number> {
  try {
    const settings = await getStoreData("settings", "data/settings.json", DEFAULT_SETTINGS);
    const offer = getFestivalOffer(settings);
    if (!offer.enabled || !isFestivalSaleLive(offer)) return 0;
    const pct = Number((offer as { discount_percent?: unknown }).discount_percent) || 0;
    return pct > 0 && pct <= 90 ? Math.round(pct) : 0;
  } catch {
    return 0;
  }
}

/** Price after applying the sale %. Mirror of applySale() in lib/sale-pricing.ts. */
export function applySaleServer(price: number, pct: number): number {
  if (!pct || pct <= 0) return price;
  return Math.max(1, Math.round(price * (1 - pct / 100)));
}
