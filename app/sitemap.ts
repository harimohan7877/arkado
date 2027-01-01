import { checkDirectory } from "@/lib/sitemap-coverage";
import { getPublicExamDirectory } from "@/lib/exam-directory";
import { FREE_MOCKS } from "@/lib/free-mocks";
import type { MetadataRoute } from "next";
import { getSiteUrl, fetchCoursesServer, examSlug } from "@/lib/seo";
import { fetchActiveBlogPostsServer } from "@/lib/blog";

export const revalidate = 86400;

/**
 * Real lastmod when the record carries an update timestamp, otherwise
 * omitted — a made-up "now" on every generation teaches Google to ignore
 * lastmod entirely.
 */
function toLastMod(value: unknown): Date | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  // Static routes have no reliable update timestamp in code — lastmod omitted.
  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/exams",
    "/free-mock-tests",
    ...FREE_MOCKS.map(mock => `/free-mock-tests/${mock.id}`),
    "/about",
    "/contact",
    "/blog",
    "/faq",
    "/terms",
    "/privacy",
    "/refund",
  ].map((path) => ({
    url: `${siteUrl}${path || "/"}`,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1 : 0.6,
  }));

  const [courses, { categories, exams, source }, blogPosts] = await Promise.all([
    fetchCoursesServer(),
    getPublicExamDirectory(),
    fetchActiveBlogPostsServer(),
  ]);

  // Fail an incomplete production build before deployment. On ISR errors
  // Next keeps the previous sitemap instead of publishing a tiny fallback.
  const coverage = checkDirectory(courses, exams, categories);
  const inconsistent = Object.values(coverage).some(count => count > 0);
  // A primary directory can intentionally hide a board. Guard against
  // wholesale data loss without blocking individual admin changes.
  const broken = !courses.length || !categories.length || !exams.length ||
    coverage.duplicateExamPaths > 0 || coverage.duplicateExamIds > 0 ||
    coverage.missingExams > exams.length || (source !== "primary" && inconsistent);
  if (broken || inconsistent) {
    const details = JSON.stringify({ source, kits: courses.length, exams: exams.length,
      categories: categories.length, ...coverage });
    if (broken && process.env.VERCEL_ENV === "production") throw new Error("Incomplete sitemap " + details);
    console.warn("Incomplete sitemap", details);
  }

  const courseRoutes: MetadataRoute.Sitemap = courses
    .filter((c) => c.is_active !== false && (c.slug || (c.id && !/^\d+$/.test(c.id))))
    .map((c) => ({
      url: `${siteUrl}/course/${c.slug || c.id}`,
      lastModified: toLastMod((c as { updated_at?: unknown }).updated_at),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));

  const activeExams = exams.filter((e) => e.is_active !== false);
  const activeCategoryIds = new Set(activeExams.map((e) => e.category_id).filter(Boolean));

  const categoryRoutes: MetadataRoute.Sitemap = categories
    .filter((c) => activeCategoryIds.has(c.id))
    .map((c) => ({
      url: `${siteUrl}/category/${c.id}`,
      lastModified: toLastMod((c as { updated_at?: unknown }).updated_at),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

  const blogRoutes: MetadataRoute.Sitemap = blogPosts.map((p) => ({
    url: `${siteUrl}/blog/${p.slug}`,
    lastModified: p.updated_at ? new Date(p.updated_at) : undefined,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  // Exam pages live at /exams/<slug> (see app/exams/[slug]/page.tsx).
  // The old numeric /course/<exam-id> hub URLs are NOT listed — those URLs
  // 308-redirect to the exam page, so listing them would be listing
  // non-canonical duplicates.
  const examRoutes: MetadataRoute.Sitemap = activeExams
    .map((e) => ({
      url: `${siteUrl}/exams/${examSlug(e)}`,
      lastModified: toLastMod((e as { updated_at?: unknown }).updated_at),
      changeFrequency: "weekly" as const,
      priority: 0.75,
    }));

  // Dedupe: an exam URL could theoretically collide with a course URL.
  const seen = new Set<string>();
  const all = [...staticRoutes, ...courseRoutes, ...examRoutes, ...categoryRoutes, ...blogRoutes];
  const deduped = all.filter((r) => {
    if (seen.has(r.url)) return false;
    seen.add(r.url);
    return true;
  });

  return deduped;
}
