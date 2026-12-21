import { expect, it, vi } from "vitest";
import { searchSource } from "@/lib/search-source";
import { getPublicCatalog, getStoreData } from "@/lib/store-data";
import { getPublicSettings } from "@/lib/home-data";

vi.mock("next/cache", () => ({ unstable_cache: (read: unknown) => read }));
vi.mock("@/lib/store-data", () => ({
  getPublicCatalog: vi.fn(async () => [{ id: "kit" }]),
  getStoreData: vi.fn(async () => [{ id: "group", is_active: true }]),
  isFallbackCatalog: () => false,
}));
vi.mock("@/lib/home-data", () => ({ getPublicSettings: vi.fn(async () => ({ paper_cbts: {} })) }));

it("skips directory and mock reads for kits-only grids, preserving full searches", async () => {
  const grid = await searchSource({ kitsOnly: true });
  expect(grid.values).toEqual([[{ id: "kit" }], [], undefined]);
  expect(grid.degraded).toBe(false);
  expect(getPublicCatalog).toHaveBeenCalledOnce();
  expect(getStoreData).not.toHaveBeenCalled();
  expect(getPublicSettings).not.toHaveBeenCalled();
  const full = await searchSource();
  expect(full.values[1][0].id).toBe("group");
  expect(full.values[2]).toEqual({});
  expect(getStoreData).toHaveBeenCalledOnce();
  expect(getPublicSettings).toHaveBeenCalledOnce();
});

const deferred = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({after: deferred}));
vi.mock("@/lib/catalog-snapshot", () => ({savedKits: async () => [{id:"saved"}]}));

it("keeps the original cold read alive after returning the snapshot without starting another read", async () => {
  vi.useFakeTimers();
  try {
    vi.clearAllMocks();
    let finish!: () => void;
    vi.mocked(getPublicCatalog).mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve([{id:"live"}]);
    }));
    const grid = searchSource({kitsOnly:true});
    await vi.advanceTimersByTimeAsync(1251);
    expect((await grid).partialCatalog).toBe(true);
    let complete = false;
    const pending = deferred.mock.calls[0][0]().then(()=>{complete=true;});
    await Promise.resolve();
    expect(complete).toBe(false);
    finish();
    await pending;
    expect(complete).toBe(true);
    expect(getPublicCatalog).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});
