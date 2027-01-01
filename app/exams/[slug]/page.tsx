import { structuredJson } from "@/lib/structured-name";
import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getPublicExamDirectory } from "@/lib/exam-directory";
import { catalogExamForRoute, missingGroupId, kitExamId } from "@/lib/catalog-exam-route";
import { readRouteGroupKits } from "@/lib/store-data";
import { practiceForExam } from "@/lib/practice-links";
import { practiceLaunch } from "@/lib/free-mocks/library";
import { studentDefaults } from "@/lib/student-ui";
import ExamNotices from "@/components/ExamNotices";
import { reviewedCalendar } from "@/lib/calendar-data";
import { istDate } from "@/lib/exam-calendar";
import { examNotices } from "@/lib/exam-notices";
import { checkedPractice } from "@/lib/free-mocks/r2-index";
import { examSamples } from "@/lib/exam-samples";
import { kitLabel } from "@/lib/kit-label";
import Image from "next/image";
import { permanentRedirect, notFound } from "next/navigation";
import {ExamKitGrid} from "@/components/KitFilters";
import KitBuilder from "@/components/KitBuilder";

import Navbar from "@/components/CartNavbar";
import Footer from "@/components/Footer";
import {
  getSiteUrl,
  fetchCoursesServer,
  fetchSalePctServer,
  applySaleServer,
  examSlug,
  findExamBySlug,
  absoluteImageUrl,
  toMetaDescription,
  unbrandedTitle,
} from "@/lib/seo";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

async function resolveSlug(params: PageProps["params"]): Promise<string> {
  const resolved = await Promise.resolve(params);
  return resolved.slug;
}

// Regenerate visited exam pages on demand, keeping builds independent of catalogue size.
const getDirectory = cache(getPublicExamDirectory);
export const revalidate = 604800;
export function generateStaticParams() { return []; }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  try {
    const slug = await resolveSlug(params);
    const { exams } = await getDirectory();
    const exam = findExamBySlug(exams, slug) ??
      (missingGroupId(slug) ? catalogExamForRoute(slug, []) :
        /^(?:exam-)?\d+$/.test(slug) ? catalogExamForRoute(slug, await fetchCoursesServer()) : undefined);
    if (!exam) return {};

    const examId = String(exam.id);
    const hasFreeMock = Boolean(
      practiceForExam(examId) || checkedPractice.some((row) => row.exams.includes(examId))
    );
    const rawTitle = exam.meta_title?.trim() || `${exam.name} — Study Material, Notes & MCQs`;
    const baseTitle = unbrandedTitle(rawTitle);
    const title =
      hasFreeMock && !/free|mock\s+test/i.test(baseTitle) && baseTitle.length + 18 <= 68
        ? `${baseTitle} – Free Mock & PDF`
        : baseTitle;
    const baseDescription =
      exam.meta_description?.trim() ||
      `${exam.name}${exam.board ? ` (${exam.board})` : ""} exam preparation: subject-wise MCQ books, selection kits and mock tests.`;
    const enrichedDescription =
      hasFreeMock && !/\bfree\b/i.test(baseDescription) && baseDescription.length + 34 <= 155
        ? `${baseDescription.replace(/\.\s*$/, "")}. Try free CBT mock preview online.`
        : baseDescription;
    const description = toMetaDescription(enrichedDescription);
    const url = `${siteUrl}/exams/${examSlug(exam)}`;
    const image = absoluteImageUrl(exam.logo_url);

    return {
      title,
      description,
      alternates: { canonical: url },
      openGraph: {
        type: "website",
        siteName: "Arkado",
        title,
        description,
        url,
        ...(image ? { images: [{ url: image, alt: exam.name }] } : {}),
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        ...(image ? { images: [image] } : {}),
      },
    };
  } catch {
    return {};
  }
}

export default async function ExamPage({ params }: PageProps) {
  const siteUrl = getSiteUrl();
  const slug = await resolveSlug(params);
  const { exams, source } = await getDirectory();
  const exam = findExamBySlug(exams, slug) ??
    (missingGroupId(slug) ? catalogExamForRoute(slug, []) :
      /^(?:exam-)?\d+$/.test(slug) ? catalogExamForRoute(slug, await fetchCoursesServer()) : undefined);
  if (!exam) {
    if (source !== "primary") throw new Error("Exam directory temporarily unavailable");
    notFound();
  }

  // Numeric id (or an old derived slug) in the URL → canonical slug URL.
  const canonicalSlug = examSlug(exam);
  if (slug !== canonicalSlug) {
    permanentRedirect(`${siteUrl}/exams/${canonicalSlug}`);
  }

  const allCourses = await fetchCoursesServer();
  const groupCourses = missingGroupId(String(exam.id))
    ? await readRouteGroupKits(String(exam.id)) : [];
  const courses = (groupCourses.length ? groupCourses : allCourses)
    .filter((c) => c.is_active !== false && kitExamId(c) === String(exam.id))
    .map(c => ({ ...c, exam_id: String(exam.id) }))
    .sort((a, b) => (a.priority || 0) - (b.priority || 0));
  if (!allCourses.length && !missingGroupId(String(exam.id))) throw new Error("Kit catalog temporarily unavailable");
  const salePct = await fetchSalePctServer();
  const minPrice = courses.length
    ? Math.min(...courses.map((c) => applySaleServer(c.price, salePct)))
    : 0;
  const examId = String(exam.id);
  const notices = examNotices(reviewedCalendar, examId, istDate());
  const nativePractice = practiceForExam(examId);
  const samples = examSamples(examId, courses);
  // Keep distinct papers selectable (e.g. CTET I and II). Prefer the indexed
  // R2 version when a legacy demo has the same title. No library search request.
  const papers = new Map<string, string>();
  if (!nativePractice) {
    for (const entry of checkedPractice) {
      if (entry.exams.includes(examId) && !papers.has(entry.title)) {
        papers.set(entry.title, practiceLaunch(entry.href));
      }
    }
  }
  // Close the loop within a category so every exam has incoming links.
  const siblings = exams.filter(e => e.category_id === exam.category_id);
  const position = siblings.indexOf(exam);
  const related = Array.from({ length: Math.min(4, siblings.length - 1) },
    (_, i) => siblings[(position + i + 1) % siblings.length]);
  const examUrl = `${siteUrl}/exams/${canonicalSlug}`;

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "All Exams", item: `${siteUrl}/exams` },
      ...(exam.category_id ? [{ "@type": "ListItem", position: 3,
        name: exam.category_name || exam.category_id, item: `${siteUrl}/category/${exam.category_id}` }] : []),
      { "@type": "ListItem", position: exam.category_id ? 4 : 3, name: exam.name, item: examUrl },
    ],
  };
  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${exam.name} — Study Material`,
    itemListElement: courses.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.title,
      url: `${siteUrl}/course/${c.slug || c.id}`,
    })),
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredJson(breadcrumbLd) }}
      />
      {courses.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: structuredJson(itemListLd) }}
        />
      )}
      <Navbar />

      <main className="flex-1">
        {/* HERO */}
        <section className="bg-stone-900 text-white py-5 sm:py-8 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <Link href="/" prefetch={false} className="hover:underline text-stone-400">Home</Link>
              <span className="text-stone-500">/</span>
              <Link href="/exams" prefetch={false} className="hover:underline text-stone-400">All Exams</Link>
              {exam.category_id && <>
                <span className="text-stone-500">/</span>
                <Link href={`/category/${exam.category_id}`} prefetch={false} className="hover:underline text-stone-400">
                  {exam.category_name || "Category"}
                </Link>
              </>}
              <span className="text-stone-500">/</span>
              <span className="text-amber-400 font-bold">{exam.name}</span>
            </div>
            <div className="flex items-start gap-3 sm:gap-5">
              {exam.logo_url && (
                <div className="size-16 sm:size-24 rounded-2xl bg-white p-1 shrink-0 flex items-center justify-center overflow-hidden">
                  <Image
                    src={exam.logo_url}
                    alt={exam.name}
                    width={96}
                    height={96}
                    unoptimized
                    className="object-contain max-h-full max-w-full"
                  />
                </div>
              )}
              <div className="min-w-0 break-words">
                <h1 className="text-xl sm:text-4xl font-black tracking-tight text-white leading-tight">
                  {exam.name}
                </h1>
                <p className="text-stone-300 text-sm sm:text-base mt-2 max-w-2xl leading-relaxed">
                  {[exam.board, exam.eligibility, exam.exam_pattern].filter(Boolean).join(" • ")}
                </p>
                <p className="text-stone-300 text-xs sm:text-sm mt-2">
                  {courses.length > 0 ? (
                    <>
                      <span className="text-amber-400 font-bold">{courses.length}</span>{" "}
                      {courses.length === 1 ? "course" : "courses"}
                      {minPrice > 0 && (
                        <>
                          {" "}• starting at{" "}
                          <span className="text-amber-400 font-bold">₹{minPrice.toLocaleString("en-IN")}</span>
                        </>
                      )}
                      {exam.applicant_scale ? ` • ${exam.applicant_scale} applicants` : ""}
                    </>
                  ) : (
                    "Study material for this exam is being prepared."
                  )}
                </p>
              </div>
            </div>
            {notices.length > 0 && <ExamNotices entries={notices} />}
            {(courses.length > 0 || nativePractice || papers.size > 0 || samples.length > 0) && (
              <nav aria-label={exam.name} className="flex flex-wrap gap-2 text-sm font-bold">
                {courses.length > 0 && (
                  <a href="#study-kits" className="inline-flex min-h-11 flex-auto items-center justify-center rounded-xl bg-amber-300 px-4 text-stone-950 hover:bg-amber-200 active:scale-[.98] sm:flex-none">
                    {studentDefaults.builder} ({courses.length}) ↓
                  </a>
                )}
                {nativePractice && (
                  <Link href={nativePractice} prefetch={false}
                    className="inline-flex min-h-11 flex-auto items-center justify-center rounded-xl bg-white px-4 text-stone-900 hover:bg-amber-50 active:scale-[.98] sm:flex-none">
                    Free Practice · 20 questions →
                  </Link>
                )}
                {Array.from(papers, ([title, href]) => (
                  <a key={title} href={href} rel="nofollow"
                    className="inline-flex min-h-11 flex-auto items-center justify-center rounded-xl bg-white px-4 py-2 text-center text-stone-900 hover:bg-amber-50 active:scale-[.98] sm:flex-none">
                    {studentDefaults.free_cbt} · {title} →
                  </a>
                ))}
                {samples.length > 0 && (
                  <a href="#free-pdfs" className="inline-flex min-h-11 flex-auto items-center justify-center rounded-xl border border-stone-400 px-4 text-white hover:bg-white/10 active:scale-[.98] sm:flex-none">
                    Free sample PDFs ({samples.length}) ↓
                  </a>
                )}
              </nav>
            )}
          </div>
        </section>

        {/* COURSES */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
          {samples.length > 0 && (
            <section id="free-pdfs" aria-labelledby="pdf-heading"
              className="mb-5 scroll-mt-36 rounded-xl border border-stone-200 bg-white px-4 py-3">
              <h2 id="pdf-heading" className="font-bold text-stone-900">Free sample PDFs ({samples.length})</h2>
              <ul className={samples.length > 1 ? "grid gap-x-6 sm:grid-cols-2" : "grid"}>
                {samples.slice(0, 2).map((row, index) => sampleRow(row, exam.name, index + 1))}
              </ul>
              {samples.length > 2 && (
                <details>
                  <summary className="cursor-pointer py-3 text-sm font-bold text-amber-900 hover:underline active:opacity-80">
                    More PDFs ({samples.length - 2})
                  </summary>
                  <ul className="grid gap-x-6 sm:grid-cols-2">{samples.slice(2).map((row, index) => sampleRow(row, exam.name, index + 3))}</ul>
                </details>
              )}
            </section>
          )}
          <div id="study-kits" className="flow-root scroll-mt-36"><KitBuilder kits={courses} /></div>
          {courses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center space-y-3">
              <h2 className="text-base font-bold text-stone-800">Courses coming soon</h2>
              <p className="text-sm text-stone-500">
                Notes, MCQ books and mock tests for {exam.name} are being prepared.
                Check back soon, or browse{" "}
                <Link href="/exams" prefetch={false} className="text-amber-700 font-bold hover:underline">
                  all exams
                </Link>
                .
              </p>
            </div>
          ) : (
            <ExamKitGrid kits={courses.map(({title,language,badge,price})=>({title,language,badge,price}))}>
              {courses.map((course) => {
                const price = applySaleServer(course.price, salePct);
                const cover = course.cover_image || exam.logo_url;
                return (
                  <Link
                    key={course.id}
                    prefetch={false}
                    href={`/course/${course.slug || course.id}`}
                    className="bg-white rounded-2xl border border-stone-200 hover:border-amber-400 hover:shadow-md transition flex items-center gap-4 p-4"
                  >
                    {cover ? (
                      <div className="relative w-[34%] max-w-32 shrink-0 aspect-[2/3] overflow-hidden rounded-md shadow-md">
                        <Image
                          src={cover}
                          alt={course.title}
                          fill
                          unoptimized
                          className="object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-1/3 aspect-[2/3] bg-stone-100 flex items-center justify-center">
                        <span className="text-sm font-black text-stone-500">Arkado</span>
                      </div>
                    )}
                    <div className="min-w-0 flex flex-col flex-1 gap-2">
                      {course.badge && (
                        <span className="self-start text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-100">
                          {course.badge}
                        </span>
                      )}
                      <h2 className="text-base font-bold text-stone-900 leading-snug break-words">
                        {kitLabel(course.title)}
                      </h2>
                      {course.language && <p className="text-xs text-stone-600">{course.language}</p>}
                      <div className="mt-auto pt-2 flex flex-wrap items-baseline gap-2">
                        <span className="text-lg font-black text-stone-900">
                          ₹{price.toLocaleString("en-IN")}
                        </span>
                        {course.original_price > price && (
                          <span className="text-sm text-stone-400 line-through">
                            ₹{course.original_price.toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </ExamKitGrid>
          )}
        </section>
        {related.length > 0 && (
          <nav aria-label="Related exams" className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
            <h2 className="mb-3 text-lg font-bold">More exams in {exam.category_name || "this category"}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {related.map(other => (
                <Link key={other.id} prefetch={false} href={`/exams/${examSlug(other)}`}
                  className="rounded-xl border border-stone-200 bg-white p-4 text-sm font-semibold text-amber-900 hover:border-amber-600">
                  {other.name} →
                </Link>
              ))}
            </div>
          </nav>
        )}
      </main>

      <Footer />
    </div>
  );
}

function sampleRow(row: ReturnType<typeof examSamples>[number], examName: string, number: number) {
  const { url, kitHref } = row;
  const title = row.title || `${examName} · Sample ${number}`;
  return (
    <li key={url} className="flex items-center gap-3 border-b border-stone-100 text-sm">
      <a href={url} target="_blank" rel="noopener noreferrer"
        className="min-w-0 flex-1 break-words py-3 font-medium text-stone-800 hover:underline active:opacity-75">
        {title} <span className="whitespace-nowrap text-amber-900">PDF ↗</span>
      </a>
      {!row.title ? (
        <a href="#study-kits" className="shrink-0 py-3 font-semibold text-amber-900 hover:underline active:opacity-75">
          View kits ↓
        </a>
      ) : kitHref && (
        <Link href={kitHref} prefetch={false} aria-label={`View kit: ${title}`}
          className="shrink-0 py-3 font-semibold text-amber-900 hover:underline active:opacity-75">
          View kit →
        </Link>
      )}
    </li>
  );
}
