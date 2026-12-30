import { describe, expect, it } from "vitest";
import { catalogExamForRoute, kitExamId } from "../lib/catalog-exam-route";
import { routeGroupPreview, routeGroupSample } from "../lib/route-group-previews";
import type { StudyKit } from "../lib/store-types";

describe("catalog exam routes", () => {
  const kits = [
    { id: "one", exam_id: "8517", title: "OICL AO: English", is_active: true },
    { id: "two", exam_id: "8517", title: "OICL AO: Reasoning", is_active: true },
    { id: "other", exam_id: "8518", title: "Other", is_active: true },
  ] as StudyKit[];
  it("resolves numeric and canonical fallback URLs to the same group", () => {
    expect(catalogExamForRoute("8517", kits)?.slug).toBe("oicl-ao-generalist-8517");
    expect(catalogExamForRoute("oicl-ao-generalist-8517", kits)?.course_ids).toEqual(["one", "two"]);
    expect(catalogExamForRoute("oicl-ao-generalist-8517", [])?.name).toContain("OICL");
  });
  it("rejects unknown IDs and non-exam paths", () => {
    expect(catalogExamForRoute("9999", kits)).toBeUndefined();
    expect(catalogExamForRoute("anything", kits)).toBeUndefined();
  });
  it("recovers only known kit IDs and preserves explicit exam IDs", () => {
    const id = "rrb-lab-assistant-grade-iii-10-full-mock-tests-bundle";
    expect(kitExamId({ id })).toBe("8520");
    expect(kitExamId({ id, exam_id: "9999" })).toBe("9999");
    expect(routeGroupSample(id)).toContain("drive.google.com/file/d/");
    expect(routeGroupPreview("8518")).toContain("rrb-junior-translator");
    expect(routeGroupPreview("8518", "paper-2")).toBeNull();
  });
});
