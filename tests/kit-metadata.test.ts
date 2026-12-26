import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { kitMetadata } from "../lib/kit-metadata";

test("public kit snapshot has distinct search titles and descriptions", () => {
  const kits: Parameters<typeof kitMetadata>[0][] = JSON.parse(
    gunzipSync(readFileSync("data/public-kits.json.gz")).toString()
  );
  expect(kits.length).toBeGreaterThanOrEqual(4702);
  const metadata = kits.map(kitMetadata);
  for (const key of ["title", "description"] as const) {
    const values = metadata.map(row => row[key].normalize("NFC").trim().toLowerCase().replace(/\s+/g, " "));
    expect(values).not.toContain("");
    const seen = new Set<string>();
    const duplicates = values.filter(value => {
      if (seen.has(value)) return true;
      seen.add(value);
      return false;
    });
    expect(duplicates).toEqual([]);
  }
  expect(Math.max(...metadata.map(row => row.description.length))).toBeLessThanOrEqual(155);
});

test("retains mock count and paper when preparing search metadata", () => {
  const kit = { title: "MPPSC - Prelims (Paper-II CSAT: 100Q): 5 फुल-सिलेबस मॉक टेस्ट" };
  expect(kitMetadata(kit).title).toContain("Paper-II CSAT");
  expect(kitMetadata(kit).title).toContain("5 Mock Tests");
});
