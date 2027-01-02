// Auto-generated static preview manifest — served from Vercel Edge CDN
// with zero Supabase queries, zero Lambda calls, and zero runtime PDF work.
const R2_ORIGIN = "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/";

const PREVIEW_MAP: Record<string, readonly string[]> = {
  "sample-pdfs/all-india-sainik-schools-entrance-examination-aissee.pdf": ["/sample-previews/all-india-sainik-schools-entrance-examination-aissee-p1.webp", "/sample-previews/all-india-sainik-schools-entrance-examination-aissee-p2.webp"],
  "sample-pdfs/bihar-police-bpssc-sub-inspector.pdf": ["/sample-previews/bihar-police-bpssc-sub-inspector-p1.webp", "/sample-previews/bihar-police-bpssc-sub-inspector-p2.webp"],
  "sample-pdfs/bpsc-cce-70-71.pdf": ["/sample-previews/bpsc-cce-70-71-p1.webp", "/sample-previews/bpsc-cce-70-71-p2.webp"],
  "sample-pdfs/delhi-police-constable.pdf": ["/sample-previews/delhi-police-constable-p1.webp", "/sample-previews/delhi-police-constable-p2.webp"],
  "sample-pdfs/dsssb-ii-dass-grade-ii.pdf": ["/sample-previews/dsssb-ii-dass-grade-ii-p1.webp", "/sample-previews/dsssb-ii-dass-grade-ii-p2.webp"],
  "sample-pdfs/hssc-mining-inspector-geologist-37.pdf": ["/sample-previews/hssc-mining-inspector-geologist-37-p1.webp", "/sample-previews/hssc-mining-inspector-geologist-37-p2.webp"],
  "sample-pdfs/ibps-sbi-ibps-po-management-trainee.pdf": ["/sample-previews/ibps-sbi-ibps-po-management-trainee-p1.webp", "/sample-previews/ibps-sbi-ibps-po-management-trainee-p2.webp"],
  "sample-pdfs/ibps-sbi-ibps-rrb-office-assistant.pdf": ["/sample-previews/ibps-sbi-ibps-rrb-office-assistant-p1.webp", "/sample-previews/ibps-sbi-ibps-rrb-office-assistant-p2.webp"],
  "sample-pdfs/ibps-sbi-sbi-junior-associates-customer-support.pdf": ["/sample-previews/ibps-sbi-sbi-junior-associates-customer-support-p1.webp", "/sample-previews/ibps-sbi-sbi-junior-associates-customer-support-p2.webp"],
  "sample-pdfs/ibps-sbi-sbi-sbi-po.pdf": ["/sample-previews/ibps-sbi-sbi-sbi-po-p1.webp", "/sample-previews/ibps-sbi-sbi-sbi-po-p2.webp"],
  "sample-pdfs/iit-bombay-ceed.pdf": ["/sample-previews/iit-bombay-ceed-p1.webp", "/sample-previews/iit-bombay-ceed-p2.webp"],
  "sample-pdfs/indian-armed-forces-afcat.pdf": ["/sample-previews/indian-armed-forces-afcat-p1.webp", "/sample-previews/indian-armed-forces-afcat-p2.webp"],
  "sample-pdfs/jee-main-paper-1-b-e-b-tech.pdf": ["/sample-previews/jee-main-paper-1-b-e-b-tech-p1.webp", "/sample-previews/jee-main-paper-1-b-e-b-tech-p2.webp"],
  "sample-pdfs/mpsc-civil-judge-junior-division-and-judicial-magistrate-first-class.pdf": ["/sample-previews/mpsc-civil-judge-p1.webp", "/sample-previews/mpsc-civil-judge-p2.webp"],
  "sample-pdfs/rajasthan-police-constable.pdf": ["/sample-previews/rajasthan-police-constable-p1.webp", "/sample-previews/rajasthan-police-constable-p2.webp"],
  "sample-pdfs/reet-1-1-5.pdf": ["/sample-previews/reet-1-1-5-p1.webp", "/sample-previews/reet-1-1-5-p2.webp"],
  "sample-pdfs/rsmssb-rajasthan-cet-12.pdf": ["/sample-previews/rsmssb-rajasthan-cet-12-p1.webp", "/sample-previews/rsmssb-rajasthan-cet-12-p2.webp"],
  "sample-pdfs/rsmssb-rajasthan-cet.pdf": ["/sample-previews/rsmssb-rajasthan-cet-p1.webp", "/sample-previews/rsmssb-rajasthan-cet-p2.webp"],
  "sample-pdfs/rsmssb-rajasthan-patwari.pdf": ["/sample-previews/rsmssb-rajasthan-patwari-p1.webp", "/sample-previews/rsmssb-rajasthan-patwari-p2.webp"],
  "sample-pdfs/ssc-cgl.pdf": ["/sample-previews/ssc-cgl-p1.webp", "/sample-previews/ssc-cgl-p2.webp"],
  "sample-pdfs/ssc-chsl-10-2.pdf": ["/sample-previews/ssc-chsl-10-2-p1.webp", "/sample-previews/ssc-chsl-10-2-p2.webp"],
  "sample-pdfs/ssc-gd-capfs-nia-ssf.pdf": ["/sample-previews/ssc-gd-capfs-nia-ssf-p1.webp", "/sample-previews/ssc-gd-capfs-nia-ssf-p2.webp"],
  "sample-pdfs/ssc-mts.pdf": ["/sample-previews/ssc-mts-p1.webp", "/sample-previews/ssc-mts-p2.webp"],
  "sample-pdfs/up-police-constable.pdf": ["/sample-previews/up-police-constable-p1.webp", "/sample-previews/up-police-constable-p2.webp"],
  "sample-pdfs/upsssc-iti-instructor.pdf": ["/sample-previews/upsssc-iti-instructor-p1.webp", "/sample-previews/upsssc-iti-instructor-p2.webp"],
};

/** Returns static WebP preview image paths for a known R2 sample PDF, if available. */
export function getSamplePreviewImages(samplePdfUrl?: string): readonly string[] {
  if (!samplePdfUrl) return [];
  const trimmed = samplePdfUrl.trim();
  if (!trimmed.startsWith(R2_ORIGIN)) return [];
  const key = trimmed.slice(R2_ORIGIN.length).split("?")[0];
  return PREVIEW_MAP[key] || [];
}
