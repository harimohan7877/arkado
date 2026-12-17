import { expect, it } from "vitest";
import { kitPageHref, paginationNumbers, KIT_PAGE_SIZE } from "@/lib/pagination";

it("keeps the query, resets page one and targets the top of the kits", () => {
  const q = "CET + ग्रेजुएट & SSC";
  const url = new URL(kitPageHref(q, 4), "https://arkado.store");
  expect(url.searchParams.get("q")).toBe(q);
  expect(url.searchParams.get("page")).toBe("4");
  expect(kitPageHref("", 1)).toBe("/search#kits");
});
it("keeps nearby pages reachable even for 40,000 kits", () => {
  const pages = Math.ceil(40000 / KIT_PAGE_SIZE);
  for (const current of [1, 2, 4, 900, pages - 1, pages]) {
    const links = paginationNumbers(current, pages);
    expect(links.length).toBeLessThanOrEqual(7);
    for (const n of [1, current, Math.max(1, current - 1), Math.min(pages, current + 1), pages])
      expect(links).toContain(n);
  }
});
