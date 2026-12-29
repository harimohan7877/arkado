import { afterEach, expect, it, vi } from "vitest";
import { bookmarks, changeBookmark, maximumSaved, savedKits } from "../lib/saved-kits";
const kit = { id: "1", slug: "cet-12", title: "CET" };
afterEach(() => vi.unstubAllGlobals());
it("keeps only safe, unique, bounded local kit pointers", () => {
  expect(bookmarks([null, {}, { ...kit, slug: "../login" }, { ...kit, price: 1 }, kit])).toEqual([
    kit,
  ]);
  expect(bookmarks("bad")).toEqual([]);
  expect(
    bookmarks(Array.from({ length: 100 }, (_, i) => ({ ...kit, id: String(i) })))
  ).toHaveLength(maximumSaved);
});
it("saves and removes on this device and never discards another bookmark at capacity", () => {
  let data: string | null = null;
  vi.stubGlobal("localStorage", {
    getItem: () => data,
    setItem: (_: string, d: string) => {
      data = d;
    },
    removeItem: () => {
      data = null;
    },
  });
  expect(changeBookmark(kit, true)).toBe("ok");
  expect(changeBookmark(kit, true)).toBe("ok");
  expect(savedKits()).toEqual([kit]);
  expect(changeBookmark(kit, false)).toBe("ok");
  expect(data).toBeNull();
  data = JSON.stringify(Array.from({ length: maximumSaved }, (_, i) => ({ ...kit, id: "k" + i })));
  const before = data;
  expect(changeBookmark(kit, true)).toBe("full");
  expect(data).toBe(before);
});
it("does not claim success when storage is blocked", () => {
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem: () => {
      throw Error();
    },
  });
  expect(changeBookmark(kit, true)).toBe("error");
});
