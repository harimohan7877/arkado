import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { catalogDelta } from "../scripts/catalog-delta";

it("uses stable IDs and canonical keys, preserving nested list order", () => {
  const row = { id: "001", nested: { a: [1, 2], b: 3 } };
  const before = [row, { id: "2" }, { id: "3" }, { id: "4" }];
  const current = [
    { id: "2", price: 90 },
    { nested: { b: 3, a: [1, 2] }, id: "001" },
    { id: "1" },
    { id: "4" },
    { id: "4" },
  ];
  expect(catalogDelta(before, current).summary).toEqual({
    added: ["1"],
    changed: ["2"],
    removed: ["3"],
    ambiguous: ["4"],
    unchanged: 1,
  });
  const reversed = { ...row, nested: { b: 3, a: [2, 1] } };
  expect(catalogDelta([row], [reversed]).summary.changed).toEqual(["001"]);
  expect(catalogDelta([row, row], []).summary.ambiguous).toEqual(["001"]);
  expect(() => catalogDelta([{ id: "" }], current)).toThrow("stable IDs");
});

it("keeps global duplicate and sitemap checks when skipping unchanged per-kit checks", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kit-delta-"));
  try {
    const source = join(dir, "current.json"),
      previous = join(dir, "before.json"),
      xml = join(dir, "saved.xml");
    const kit = {
      id: "one",
      slug: "shared",
      title: "First",
      price: 0,
      exam_id: "5001",
      is_active: true,
    };
    writeFileSync(previous, JSON.stringify([kit]));
    writeFileSync(source, JSON.stringify([kit, { ...kit, id: "two" }]));
    writeFileSync(xml, "<loc>https://www.arkado.store/course/old</loc>");
    const run = async () => {
      const original = process.argv;
      const output = vi.spyOn(console, "log").mockImplementation(() => {});
      try {
        process.argv = [...original.slice(0, 2), xml, source, "--baseline=" + previous];
        vi.resetModules();
        await import("../scripts/catalog-health");
        return JSON.parse(output.mock.calls[0][0]);
      } finally {
        process.argv = original;
        output.mockRestore();
      }
    };
    const report = await run();
    expect(report.issues).toMatchObject({
      check_price: ["two"],
      duplicate_slug: ["one / two"],
      duplicate_seo_title: ["one / two"],
      snapshot_only: ["/course/shared"],
      sitemap_only: ["/course/old"],
    });
    expect(await run()).toEqual(report);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
