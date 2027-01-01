import { structuredJson } from "@/lib/structured-name";
import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicExamDirectory } from "@/lib/exam-directory";
import CategoryDetailClient from "./CategoryDetailClient";
import {
  getSiteUrl,
  absoluteImageUrl,
  toMetaDescription,
  englishCategoryName,
  examSlug,
} from "@/lib/seo";

interface PageProps {
  params: Promise<{ id: string }> | { id: string };
}

async function resolveId(params: PageProps["params"]): Promise<string> {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export const revalidate = 604800;

// Generate category pages on demand and share their rendered HTML across visits.
export function generateStaticParams() {
  return [];
}

const getDirectory = cache(getPublicExamDirectory);

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  try {
    const id = await resolveId(params);
    const { categories } = await getDirectory();
    const category = categories.find((item) => item.id === id);
    if (!category) return {};

    const name = englishCategoryName(category.name);
    const title = `${name} Exam Notes, MCQs & Mock Tests`;
    const description = toMetaDescription(
      `Browse ${name} exams and find subject-wise MCQ books, printable notes and full-length practice tests.`
    );
    const url = `${siteUrl}/category/${category.id}`;
    const image = absoluteImageUrl(category.logo_url);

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
        ...(image ? { images: [{ url: image, alt: category.name }] } : {}),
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

export default async function CategoryPage({ params }: PageProps) {
  const id = await resolveId(params);
  const { categories, exams, source } = await getDirectory();
  const category = categories.find((item) => item.id === id);
  if (!category) {
    if (source !== "primary") throw new Error("Category directory temporarily unavailable");
    notFound();
  }
  const entries = exams.filter((exam) => exam.category_id === id).map((exam) => ({
    id: exam.id, name: exam.name, short_name: exam.short_name, slug: examSlug(exam),
    board: exam.board, logo_url: exam.logo_url, status: exam.status,
  }));
  const name = englishCategoryName(category.name);
  const label = name !== category.name ? `${name} · ${category.name.replace(/\s*\([^()]+\)\s*$/, "")}` : name;
  const site = getSiteUrl();
  const list = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: label,
    itemListElement: entries.map((exam, index) => ({
      "@type": "ListItem", position: index + 1, name: exam.name, url: `${site}/exams/${exam.slug}`,
    })),
  };
  const topExams = entries.slice(0, 12);
  const seoContent = entries.length > 0 ? (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 pt-4">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7 space-y-4">
        <h2 className="text-base sm:text-lg font-extrabold text-stone-900">
          About {name} Exam Preparation on Arkado
        </h2>
        <p className="text-sm text-stone-600 leading-relaxed">
          Explore structured study material across <strong>{entries.length} {name} {entries.length === 1 ? "exam" : "exams"}</strong> on Arkado.
          Each exam page groups subject-wise MCQ practice books, printable PDF notes, and full-length
          pattern-based mock tests so you can revise the complete syllabus in one place. Where available,
          you can check a free sample PDF or try an online CBT mock preview before purchasing.
        </p>
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Popular {name} Exams
          </h3>
          <div className="flex flex-wrap gap-2">
            {topExams.map((exam) => (
              <Link
                key={exam.id}
                href={`/exams/${exam.slug}`}
                prefetch={false}
                className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 transition"
              >
                {exam.short_name || exam.name}
              </Link>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-1 text-xs font-bold">
          <Link href="/free-mock-tests" prefetch={false} className="text-amber-800 hover:underline">
            Try Free Mock Tests →
          </Link>
          <Link href="/exams" prefetch={false} className="text-stone-600 hover:underline">
            Browse All Exam Categories →
          </Link>
        </div>
      </div>
    </section>
  ) : undefined;
  return <>
    {entries.length > 0 && <script type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: structuredJson(list) }} />}
    <CategoryDetailClient key={id} category={{ ...category, name: label }} exams={entries} seoContent={seoContent} />
  </>;
}
