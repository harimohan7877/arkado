import { it, expect } from "vitest";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { examResources } from "@/lib/exam-resources";
import { publicSample } from "@/lib/practice-links";
import { r2Practice } from "@/lib/free-mocks/r2-index";
import type { StudyKit } from "@/lib/store-types";

it("maps each corrected practice file to its own exam only", () => {
  const kits: StudyKit[] = JSON.parse(gunzipSync(readFileSync("data/public-kits.json.gz")).toString());
  const demos = kits.filter(k => examResources(k).practice);
  expect(demos).toHaveLength(61);
  expect(new Set(demos.map(k=>examResources(k).practice)).size).toBe(8);
  for (const kit of demos) {
    const urls = examResources(kit);
    expect(r2Practice.filter(e => e.href === urls.practice).map(e => e.exams)).toEqual([[String(kit.exam_id)]]);
    expect(publicSample(kit)).toContain("/arkado-" + kit.exam_id + "-practice-v2.pdf");
  }
  expect(kits.filter(k=>examResources(k).sample)).toHaveLength(62);
  expect(new Set(kits.filter(k=>publicSample(k)).map(k=>String(k.exam_id))).size).toBe(640);
});
it("does not replace explicit content, bind the wrong paper or expose inactive previews", () => {
  const kit = {exam_id:"8229", sample_pdf_url:"custom", demo_html_mock_url:"custom"};
  expect(examResources(kit).practice).toBeUndefined();
  expect(examResources(kit).sample).toBeUndefined();
  expect(examResources({exam_id:8251,cbt_paper_code:"II"}).practice).toBeUndefined();
  expect(examResources({exam_id:8250,is_active:false})).toEqual({});
});
