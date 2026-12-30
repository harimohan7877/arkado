import { mockOrigin } from "./free-mocks/library";

// Public, mixed-topic practice. These are not individual book extracts or
// official paper simulations. Keep explicit admin previews and paper codes.
const exams = new Set(["8033","7102","7001","7003","8228","8229","8250","8251"]);
const retired = "dsssb-accounts-statistical-legal-revenue";

export function examResources(kit: {
  exam_id?: unknown; is_active?: unknown; cbt_paper_code?: unknown;
  demo_html_mock_url?: unknown; sample_pdf_url?: unknown;
}) {
  const id = String(kit.exam_id);
  if (kit.is_active === false || (!exams.has(id) && id !== "6106")) return {};
  const pdf = kit.sample_pdf_url;
  const demo = kit.demo_html_mock_url;
  const replaceSample = !pdf ||
    (id === "8229" && pdf === mockOrigin + "/sample-pdfs/" + retired + ".pdf") ||
    (id === "6106" && typeof pdf === "string" && /^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\//.test(pdf));
  const replaceDemo = !demo || (id === "8229" && demo === mockOrigin + "/mock-tests/" + retired + ".html");
  return {
    sample: replaceSample ? mockOrigin + "/sample-pdfs/arkado-" + id + "-practice-v2.pdf" : undefined,
    practice: replaceDemo && !kit.cbt_paper_code && exams.has(id)
      ? mockOrigin + "/mock-tests/arkado-" + id + "-practice-v2.html" : undefined,
  };
}
