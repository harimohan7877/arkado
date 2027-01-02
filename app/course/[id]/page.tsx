import { catalogExamForRoute, kitExamId } from "@/lib/catalog-exam-route";
import { getPublicExamDirectory } from "@/lib/exam-directory";
import { getHeroReadyIds } from "@/lib/hero-delivery";
import { kitMetadata } from "@/lib/kit-metadata";
import { normalizeOfferPrice, syncDescriptionPrice } from "@/lib/product-schema";
import { structuredJson } from "@/lib/structured-name";
import type { Metadata } from "next";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import CourseDetailClient from "./CourseDetailClient";
import { sanitizePublicCourse } from "@/lib/home-data";
import {
  getSiteUrl,
  fetchSingleCourseServer,
  fetchExamsServer,
  fetchSalePctServer,
  applySaleServer,
  findExamById,
  examSlug,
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

// Build on first visit so a catalogue update never requires pre-rendering thousands of kits.
export const revalidate = 604800;
export function generateStaticParams() { return []; }

const getKitRoute = cache(async (id: string) => {
  try {
    const course = await fetchSingleCourseServer(id);
    if (course) return { course };
  } catch {
    const { exams, source } = await getPublicExamDirectory();
    const exam = findExamById(exams, id);
    if (exam && source === "primary") return { exam };
    // Allow a later retry when Supabase is unavailable. Do not cache an outage as a 404.
    throw new Error("Kit page temporarily unavailable");
  }
  const { exams, source } = await getPublicExamDirectory();
  const exam = findExamById(exams, id);
  if (source !== "primary") throw new Error("Exam directory temporarily unavailable");
  return { exam };
});

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  try {
    const id = await resolveId(params);
    const { course } = await getKitRoute(id);
    if (!course) return {};

    const { title, description } = kitMetadata(course);
    const url = `${siteUrl}/course/${course.slug || course.id}`;
    const image = absoluteImageUrl(course.cover_image);
    const salePct = await fetchSalePctServer();
    const offerPrice = normalizeOfferPrice(applySaleServer(course.price, salePct));

    return {
      title,
      description,
      alternates: { canonical: url },
      ...(offerPrice
        ? {
            other: {
              "product:price:amount": offerPrice.formatted,
              "product:price:currency": "INR",
              "product:availability": "in stock",
            },
          }
        : {}),
      openGraph: {
        type: "website",
        siteName: "Arkado",
        title,
        description,
        url,
        ...(image ? { images: [{ url: image, alt: title }] } : {}),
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

export default async function CoursePage({ params }: PageProps) {
  const siteUrl = getSiteUrl();
  const id = await resolveId(params);
  const { course, exam } = await getKitRoute(id);
  if (!course) {
    if (exam) permanentRedirect(`${siteUrl}/exams/${examSlug(exam)}`);
    notFound();
  }
  const canonicalId = course.slug || course.id;
  if (id !== canonicalId) permanentRedirect(`${siteUrl}/course/${canonicalId}`);

  const [initialSalePct, directory, readyIds] = await Promise.all([
    fetchSalePctServer(),
    course.exam_id ? fetchExamsServer() : Promise.resolve([]),
    getHeroReadyIds(),
  ]);
  const routeExamId = kitExamId(course);
  const parent = directory.find(e => e.id === routeExamId);
  const catalogParent = !parent && routeExamId ? catalogExamForRoute(routeExamId, [course]) : undefined;
  const resolvedParent = parent || catalogParent;
  const parentExam = resolvedParent ? { id: resolvedParent.id, slug: examSlug(resolvedParent), name: resolvedParent.name } : undefined;
  const displayPrice = applySaleServer(course.price, initialSalePct);
  const offerPrice = normalizeOfferPrice(displayPrice);
  const image = absoluteImageUrl(course.cover_image);
  const rawDescription = course.meta_description?.trim() || course.short_description || course.title;
  const jsonLd = offerPrice
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        sku: course.id,
        name: course.title.length > 150 ? kitMetadata(course).title : course.title,
        description: toMetaDescription(
          syncDescriptionPrice(rawDescription, offerPrice.numeric),
          300
        ),
        ...(image ? { image } : {}),
        brand: { "@type": "Brand", name: "Arkado" },
        offers: {
          "@type": "Offer",
          url: `${siteUrl}/course/${course.slug || course.id}`,
          priceCurrency: "INR",
          price: offerPrice.formatted,
          availability: "https://schema.org/InStock",
          shippingDetails: {
            "@type": "OfferShippingDetails",
            shippingRate: { "@type": "MonetaryAmount", value: "0", currency: "INR" },
            shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
            deliveryTime: {
              "@type": "ShippingDeliveryTime",
              handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
              transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
            },
          },
          hasMerchantReturnPolicy: {
            "@type": "MerchantReturnPolicy",
            applicableCountry: "IN",
            returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
            merchantReturnLink: `${siteUrl}/refund`,
          },
        },
      }
    : null;
  const crumbs: { name: string; url: string }[] = [{ name: "Home", url: siteUrl }];
  if (parentExam) {
    crumbs.push({ name: parentExam.name, url: `${siteUrl}/exams/${parentExam.slug}` });
  } else if (course.category) {
    crumbs.push({
      name: course.category_label || course.category,
      url: `${siteUrl}/category/${course.category}`,
    });
  }
  crumbs.push({ name: course.title, url: `${siteUrl}/course/${course.slug || course.id}` });
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.url,
    })),
  };
  const initialCourse = sanitizePublicCourse({ ...course, exam_id: routeExamId || course.exam_id });
  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: structuredJson(jsonLd) }}
        />
      )}
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: structuredJson(breadcrumbLd) }}
        />
      )}
      <CourseDetailClient
        key={id}
        params={params}
        initialCourse={initialCourse}
        parentExam={parentExam}
        reviewsEnabled={process.env.ARKADO_REVIEWS_ENABLED === "true"}
        initialSalePct={initialSalePct}
        deliveryReady={readyIds.has(course.id)}
      />
    </>
  );
}
