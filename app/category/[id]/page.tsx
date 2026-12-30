import { structuredJson } from "@/lib/structured-name";
import type { Metadata } from "next";
import { cache } from "react";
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
  return <>
    {entries.length > 0 && <script type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: structuredJson(list) }} />}
    <CategoryDetailClient key={id} category={{ ...category, name: label }} exams={entries} />
  </>;
}
