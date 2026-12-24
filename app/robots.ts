import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      // Keep search engines, ads and social link previews on the default rule.
      {
        userAgent: ["AhrefsBot", "SemrushBot", "SERankingBacklinks", "Meta-ExternalAgent", "Amazonbot"],
        disallow: "/",
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/ranjeet/", "/api/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
