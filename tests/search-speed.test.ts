import { expect, it, vi } from "vitest";
import { getSearchIndex } from "@/lib/search-index";
import { directory, searchMocks, type Tree } from "@/lib/search-directory";
import { cachedSearch, localSearch, searchKey, rememberSearch, empty } from "@/lib/search-client";
import { searchTerms } from "@/lib/discovery";

it("ranks exact and prefix matches first and calculates active minimum once", () => {
  const row = { is_active: true, exam_id: "x", price: 99 };
  const data = [
    { ...row, id: "a", title: "JSSC Maths" },
    { ...row, id: "b", title: "SSC Maths", price: 49 },
    { ...row, id: "c", title: "SSC" },
    { ...row, id: "d", title: "SSC", price: 1, is_active: false },
  ];
  const index = getSearchIndex(data);
  expect(index.find(["s"]).map((x) => x.id)).toEqual(["b", "c", "a"]);
  expect(index.find(searchTerms("एसएससी")).map((x) => x.id)).toEqual(["c", "b"]);
  expect(index.prices.get("x")).toBe(49);
  expect(getSearchIndex(data)).toBe(index);
});
it("limits public results and excludes inactive exams and private fields", () => {
  const exams = Array.from({ length: 100 }, (_, id) => ({
    id,
    name: "SSC " + id,
    is_active: id > 0,
    notes_link: "private",
  }));
  const tree = [
    { id: "ssc", name: "SSC", is_active: true, boards: [{ is_active: true, name: "SSC", exams }] },
  ] as unknown as Tree[];
  const result = directory(tree, ["ssc"], new Map([["1", 49]]), 5);
  expect(result.exams).toHaveLength(5);
  expect(result.exams[0]).toMatchObject({ id: "1", min_price: 49 });
  expect(JSON.stringify(result)).not.toContain("private");
});
it("limits 600 CBTs and deduplicates reviewed paths", () => {
  const registry = Object.fromEntries(
    Array.from({ length: 601 }, (_, i) => [
      "exam:" + i,
      {
        title: "Fixture " + i,
        language: "hi" as const,
        href: "/mock-tests/fixture-" + (i % 600) + ".html",
      },
    ])
  );
  const result = searchMocks(["fixture"], registry);
  expect(result.mockTotal).toBe(600);
  expect(result.mocks).toHaveLength(5);
});
it("normalizes aliases and serves SS from S without another fetch, then expires", async () => {
  expect(searchKey(" SSC   CGL ")).toBe(searchKey("एसएससी सीजीएल"));
  vi.useFakeTimers();
  try {
    rememberSearch(searchKey("S"), { ...empty, prefixes: { ss: { ...empty, total: 21 } } });
    expect((await localSearch(searchKey("SS")))?.total).toBe(21);
    expect(cachedSearch(searchKey("SS", 1))).toBeUndefined();
    vi.advanceTimersByTime(121000);
    expect(cachedSearch(searchKey("ss"))).toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});
it("handles a synthetic 40000 kit catalog", () => {
  const rows = Array.from({ length: 40000 }, (_, i) => ({
    id: String(i),
    title: (i % 2 ? "SSC" : "UPSC") + " Maths " + i,
    price: 49,
    exam_id: String(i % 500),
    is_active: true,
  }));
  const start = performance.now();
  const index = getSearchIndex(rows);
  expect(index.find(["s"])).toHaveLength(40000);
  const warm = performance.now();
  expect(index.find(["ssc"])).toHaveLength(20000);
  console.log(
    "40000 kits build + S / warm SSC ms",
    Math.round(warm - start),
    Math.round(performance.now() - warm)
  );
});

it("derives common pairs from active content across alphabets without a whitelist", () => {
  const rows = ["Zoology", "XRay", "गणित", "Zebra", "राज्य", "SSC", "2026", "Zinc", "Zoom"].map(
    (title, i) => ({ title, id: String(i), is_active: true })
  );
  const index = getSearchIndex([...rows, { id: "off", title: "Zy", is_active: false }]);
  for (const pair of ["zo", "xr", "गण", "रा", "ss", "20"])
    expect(index.continuations(pair[0])).toContain(pair);
  expect(index.continuations("z")).not.toContain("zy");
  expect(index.continuations("z").length).toBeLessThanOrEqual(4);
  expect(index.find(searchTerms("गण"))[0]?.title).toBe("गणित");
  expect(searchKey("र")).toContain("view=prefix");
  expect(index.find(searchTerms("Zebra")).length).toBe(1);
});
