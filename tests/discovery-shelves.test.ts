import { describe, expect, it } from "vitest";
import { distinctExams } from "@/lib/exam-calendar";
import { sanitizePublicCourse } from "@/lib/public-course";
import { kitCbt } from "@/lib/free-mocks/papers";
import { r2Practice } from "@/lib/free-mocks/r2-index";
import { kitLabel } from "@/lib/kit-label";

describe("exam discovery", () => {
  it("keeps priority order and groups numeric IDs before limiting", () => {
    const cards = [{id:"a",exam_id:5},{id:"b",exam_id:"5"},{id:"c",exam_id:"6"},{id:"d"}];
    expect(distinctExams(cards,2)).toEqual([cards[0],cards[2]]);
  });
  it("shows only a checked exam/file pair and honors paper splits", () => {
    const demo = r2Practice.find(x=>x.exams.includes("5431"))!;
    const kit={exam_id:5431,demo_html_mock_enabled:true,demo_html_mock_url:demo.href};
    const resolve = (extra:object) => kitCbt(sanitizePublicCourse({...kit,...extra})).subject;
    expect(resolve({})).toBe(demo.href);
    for (const extra of [{exam_id:1},{is_active:false},{demo_html_mock_enabled:false},
      {cbt_paper_code:"other"},{demo_html_mock_url:demo.href+"?new"}]) expect(resolve(extra)).toBeNull();
    expect(new Set(r2Practice.map(x=>x.href)).size).toBe(r2Practice.length);
  });
  it("keeps the published mock count", () => {
    expect(kitLabel("Fireman : 10 Mock Tests")).toBe("10 Mock Tests");
    expect(kitLabel("Rajasthan CET")).toBe("Rajasthan CET");
  });
});
