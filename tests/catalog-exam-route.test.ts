import { describe, expect, it } from "vitest";
import { catalogExamForRoute } from "../lib/catalog-exam-route";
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
});
