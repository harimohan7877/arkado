import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "juhffafyorfjtahscups.supabase.co",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
  serverExternalPackages: ["sharp"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  // Keep old catalog image URLs working after removing byte-identical files.
  async rewrites() {
    return [
      {
        source: "/logos/category_logos/rajasthan_cet_entrance_exams.jpg",
        destination: "/logos/categories/rajasthan-cet.jpg",
      },
      {
        source: "/logos/categories/rajasthan-general.jpg",
        destination: "/logos/rpsc.jpg",
      },
      {
        source: "/logos/category_logos/rajasthan_general_government_exams.jpg",
        destination: "/logos/rpsc.jpg",
      },
      {
        source: "/logos/categories/rajasthan-police.jpg",
        destination: "/logos/rajasthan-police.jpg",
      },
      {
        source: "/logos/category_logos/rajasthan_police_security_exams.jpg",
        destination: "/logos/rajasthan-police.jpg",
      },
      {
        source: "/logos/category_logos/rajasthan_reet_exams.jpg",
        destination: "/logos/categories/rajasthan-reet.jpg",
      },
      {
        source: "/logos/categories/rajasthan-rsmssb.jpg",
        destination: "/logos/rsmssb.jpg",
      },
      {
        source: "/logos/category_logos/rajasthan_rsmssb_exams.jpg",
        destination: "/logos/rsmssb.jpg",
      },
      {
        source: "/logos/categories/rajasthan-teaching.jpg",
        destination: "/logos/rajasthan-teaching.jpg",
      },
      {
        source: "/logos/category_logos/rajasthan_teaching_school_exams.jpg",
        destination: "/logos/rajasthan-teaching.jpg",
      },
      {
        source: "/logos/category_logos/rajasthan_high_court_court_exams.jpg",
        destination: "/logos/rajasthan-high-court.jpg",
      },
    ];
  },
  async redirects() {
    return [
      // Retired subject demos now lead to the same exam's combined preview.
      ...["maths", "hindi", "english", "reasoning", "gk"].map((subject) => ({
        source: `/mock-tests/ssc-gd-${subject}-demo-test.html`,
        destination: "/mock-tests/ssc-gd-20q-demo-cbt-simulator.html",
        permanent: true,
      })),
      {
        source: "/mock-tests/ssc-chsl-demo-test.html",
        destination: "/mock-tests/ssc-chsl-20q-demo-cbt-simulator.html",
        permanent: true,
      },
      // Legacy product slugs renamed/consolidated in catalog.
      {
        source: "/course/rrb-alp-gk-1000-mcq-book",
        destination: "/course/rrb-alp-gk_gs_ca-1000-mcq-book",
        permanent: true,
      },
      {
        source: "/course/group-d-reasoning-1000-mcq-book",
        destination: "/course/rrb-group-d-reasoning-1000-mcq-book",
        permanent: true,
      },
      {
        source: "/admin",
        destination: "/ranjeet/admin",
        permanent: false,
      },
      {
        source: "/ranjeet/dmin",
        destination: "/ranjeet/admin",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
