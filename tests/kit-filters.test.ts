import { describe, expect, it } from "vitest";
import { filterKits, readFilters } from "../lib/kit-filters";
import { kitPageHref } from "../lib/pagination";

const rows = [
  {
    title: "SSC Tier II : Quantitative Aptitude 1,000 MCQs",
    price: 79,
    language: "Hindi + English",
  },
  { title: "SSC Tier I : 10 Full Mock Tests", price: 49, language: "English" },
  { title: "Railway Prelims : GK Notes", price: 65, language: "हिन्दी" },
];
describe("study kit discovery", () => {
  it("combines language, topic and stage and distinguishes Tier I from Tier II", () => {
    expect(filterKits(rows, { lang: "both", kind: "book", topic: "math", stage: "two" })).toEqual([
      rows[0],
    ]);
    expect(filterKits(rows, { stage: "one" })).toEqual([rows[1]]);
    expect(filterKits(rows, { lang: "hi", kind: "mock" })).toEqual([]);
    expect(filterKits(rows, { kind: "notes", stage: "prelim" })).toEqual([rows[2]]);
  });
  it("sorts the complete result without mutating the index", () => {
    expect(filterKits(rows, { sort: "low" }).map((r) => r.price)).toEqual([49, 65, 79]);
    expect(rows[0].price).toBe(79);
  });
  it("only carries supported filters across pages", () => {
    const f = readFilters(new URLSearchParams("kind=mock&stage=constructor&page=54&sort=cheap"));
    expect(f).toEqual({ kind: "mock" });
    expect(kitPageHref("SSC", 2, new URLSearchParams(f).toString())).toBe(
      "/search?kind=mock&q=SSC&page=2#kits"
    );
  });
});
