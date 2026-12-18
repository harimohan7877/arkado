import type { Metadata } from "next";
import ExamsClient from "./ExamsClient";
import { getPublicExamDirectory } from "@/lib/exam-directory";
import { englishCategoryName, examSlug, getSiteUrl, toMetaDescription } from "@/lib/seo";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}/exams`;
  try {
    const title = `Government Exam Directory — SSC, UPSC, Railway & State Exams`;
    const description = toMetaDescription(
      `Browse government exams (SSC, UPSC, Railway, Police, Teaching & State exams) with pattern-decoded study material, 1000+ MCQ books and mock tests.`
    );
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
      },
      twitter: { card: "summary_large_image", title, description },
    };
  } catch {
    return {};
  }
}

export default async function ExamsPage() {
  const { categories, exams } = await getPublicExamDirectory();
  // One representative exam link per category keeps the initial directory small.
  const featuredExams = new Map<string, { name: string; href: string }>();
  for (const exam of exams) {
    if (!featuredExams.has(exam.category_id)) {
      featuredExams.set(exam.category_id, {
        name: exam.short_name || exam.name,
        href: `/exams/${examSlug(exam)}`,
      });
    }
  }
  return <ExamsClient
    initialCategories={categories.map((category) => ({ ...category, name: englishCategoryName(category.name) }))}
    featuredExams={Object.fromEntries(featuredExams)}
  />;
}
