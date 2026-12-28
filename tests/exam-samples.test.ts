import { describe, expect, it } from "vitest";
import { examSamples } from "@/lib/exam-samples";

const kit = {
  title: "Exam: English", exam_id: "A", slug: "exam-english", id: "1", is_active: true,
  sample_pdf_url: "https://drive.google.com/file/d/demo/view?resourcekey=keep",
};

describe("exam sample discovery", () => {
  it("preserves original sample, pairs the correct kit and deduplicates share variants", () => {
    expect(examSamples("A", [kit])).toEqual([{ title: "English", kitHref: "/course/exam-english", url: kit.sample_pdf_url }]);
    expect(examSamples("A", [kit, { ...kit, slug: "second", sample_pdf_url: "https://drive.google.com/file/d/demo/preview" }]))
      .toEqual([{ title: "", kitHref: undefined, url: kit.sample_pdf_url }]);
  });

  it("excludes inactive, unrelated, empty, untrusted, folder and non-sample links", () => {
    expect(examSamples("A", [{ ...kit, is_active: false }, { ...kit, exam_id: "B" },
      ...["", "https://elsewhere.example/test.pdf", "https://drive.google.com/drive/folders/123",
        "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/images/test.pdf"]
        .map(sample_pdf_url => ({ ...kit, sample_pdf_url }))])).toEqual([]);
  });

  it("accepts public R2 PDFs, skips invalid product paths", () => {
    const sample_pdf_url = "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/sample-pdfs/test.pdf";
    expect(examSamples("A", [{ ...kit, sample_pdf_url, slug: "../other" }]))
      .toEqual([{ title: "English", url: sample_pdf_url, kitHref: undefined }]);
  });
});
