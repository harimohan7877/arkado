import { expect, it } from "vitest";
import { getSamplePreviewImages } from "@/lib/sample-previews";

it("returns static WebP preview pages for mapped R2 sample PDFs", () => {
  const pages = getSamplePreviewImages(
    "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/sample-pdfs/ssc-cgl.pdf"
  );
  expect(pages).toEqual([
    "/sample-previews/ssc-cgl-p1.webp",
    "/sample-previews/ssc-cgl-p2.webp",
  ]);
  expect(
    getSamplePreviewImages(
      "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/sample-pdfs/rsmssb-rajasthan-cet.pdf?v=2"
    )
  ).toHaveLength(2);
});

it("returns empty array for unknown or non-R2 sample URLs", () => {
  expect(getSamplePreviewImages("https://drive.google.com/file/d/abc/view")).toEqual([]);
  expect(
    getSamplePreviewImages(
      "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/sample-pdfs/not-mapped.pdf"
    )
  ).toEqual([]);
  expect(getSamplePreviewImages(undefined)).toEqual([]);
});
