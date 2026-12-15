import type { Metadata } from "next";
import { cache } from "react";
import { getPublicCategories } from "@/lib/home-data";
import type { Category } from "@/lib/store-types";
import CategoryDetailClient from "./CategoryDetailClient";
import {
  getSiteUrl,
  absoluteImageUrl,
  toMetaDescription,
} from "@/lib/seo";

interface PageProps {
  params: Promise<{ id: string }> | { id: string };
}

async function resolveId(params: PageProps["params"]): Promise<string> {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export const revalidate = 3600;

// Generate category pages on demand and share their rendered HTML across visits.
export function generateStaticParams() {
  return [];
}

const getCategory = cache(async (id: string): Promise<Category | null> => {
  const categories = await getPublicCategories() as Category[];
  return categories.find((category) => category.id === id) ?? null;
});

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  try {
    const id = await resolveId(params);
    const category = await getCategory(id);
    if (!category) return {};

    const title = `${category.name} Notes & Study Material`;
    const description = toMetaDescription(
      `${category.name} exam preparation: pattern-decoded notes, topic-weightage analysis, MCQs and mock tests. Pay via PhonePe and receive links by email.`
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
  const category = await getCategory(id).catch(() => null);
  return <CategoryDetailClient key={id} params={{ id }} initialCategory={category} />;
}
