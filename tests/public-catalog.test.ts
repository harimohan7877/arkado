import { beforeEach,describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ from: vi.fn(), range: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: db.from } }));
vi.mock("next/cache", () => ({
  unstable_cache: (read: unknown) => read,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

let getPublicCatalog: typeof import("@/lib/store-data").getPublicCatalog;
beforeEach(async()=>{
 vi.resetModules();
 ({getPublicCatalog}=await import("@/lib/store-data"));
});

describe("public catalog reads", () => {
  it("deduplicates concurrent requests, pages results and strips private fields", async () => {
    const order = vi.fn().mockReturnThis();
    const select = vi.fn().mockReturnValue({ order, abortSignal: vi.fn().mockReturnThis(), retry: vi.fn().mockReturnThis(), range: db.range });
    db.from.mockReturnValue({ select });
    const row = (id: number) => ({
      id: String(id),
      title: "Study kit",
      description: JSON.stringify({
        drive_url: "private",
        file_url: "legacy private",
        sample_pdf_url: "sample",
        promo_video_url: "private",
        subjects: ["Maths"],
      }),
    });
    db.range
      .mockResolvedValueOnce({ count: 801, data: Array.from({ length: 800 }, (_, i) => row(i)) })
      .mockResolvedValueOnce({ data: [row(800)] });

    const [first, second] = await Promise.all([getPublicCatalog(), getPublicCatalog()]);
    expect(first).toBe(second);
    expect(await getPublicCatalog()).toBe(first);
    expect(first).toHaveLength(801);
    expect(db.range.mock.calls).toEqual([[0, 799], [800, 1599]]);
    expect(order.mock.calls.map(([column]) => column)).toEqual(["created_at", "id", "created_at", "id"]);
    expect(select.mock.calls.every(([columns]) => columns !== "*" && !columns.includes("drive_url") && !columns.includes("description"))).toBe(true);
    expect(first[800]).toMatchObject({ id: "800", subjects: ["Maths"] });
    expect(first[800]).not.toHaveProperty("drive_url");
    expect(first[800]).not.toHaveProperty("file_url");
    expect(first[800].sample_pdf_url).toBe("sample");
    expect(first[800]).not.toHaveProperty("promo_video_url");
  });

  it("discards partial pages when a subsequent page fails and uses the fallback", async () => {
    db.from.mockClear();
    const productSelect = { order: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), retry: vi.fn().mockReturnThis(), range: db.range };
    db.from.mockImplementation((table: string) => table === "marketplace_products"
      ? { select: () => productSelect }
      : { select: () => ({ limit: () => ({ abortSignal: vi.fn(), maybeSingle: async () => ({
        data: { openrouter_key: JSON.stringify([{ id: "legacy", drive_url: "private" }]) },
      }) }) }) });
    db.range
      .mockResolvedValueOnce({ count: 1600, data: Array.from({ length: 800 }, () => ({ id: "partial" })) })
      .mockResolvedValueOnce({ error: { code: "402" } });

    const saved = await getPublicCatalog();
    expect(saved).toHaveLength(4702);
    expect(new Set(saved.map(row=>row.id)).size).toBe(4702);
    expect(saved.every(row=>row.is_active && !row.drive_url && !row.file_url)).toBe(true);
    const { isFallbackCatalog } = await import("@/lib/store-data");
    expect(isFallbackCatalog(await getPublicCatalog())).toBe(true);
    expect(db.from.mock.calls.map(([table]) => table)).toEqual([
      "marketplace_products", "marketplace_products",
    ]);
  });
});

it("returns to primary at the retry deadline and respects an empty active catalog", async () => {
  const { isFallbackCatalog } = await import("@/lib/store-data");
  const clock = vi.spyOn(Date, "now").mockReturnValue(100000);
  try {
    const productSelect = { order: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), retry: vi.fn().mockReturnThis(), range: db.range };
    db.from.mockImplementation((table: string) => table === "marketplace_products"
      ? {select: () => productSelect}
      : {select: () => ({limit: () => ({abortSignal: vi.fn(), maybeSingle: async () => ({
        data: {openrouter_key: JSON.stringify([{id:"old"}])},
      })})})});
    db.range.mockResolvedValueOnce({error:{code:"402"}}).mockResolvedValueOnce({data:[], count:0});
    expect(isFallbackCatalog(await getPublicCatalog())).toBe(true);
    clock.mockReturnValue(159999);
    expect(isFallbackCatalog(await getPublicCatalog())).toBe(true);
    clock.mockReturnValue(160000);
    const live = await getPublicCatalog();
    expect(live).toEqual([]);
    expect(isFallbackCatalog(live)).toBe(false);
  } finally {
    clock.mockRestore();
  }
});

it("reads 4702 rows once across concurrent consumers, in six pages with at most three in flight", async () => {
  let active = 0, peak = 0;
  const offsets: number[] = [];
  const select = {
    order: vi.fn().mockReturnThis(),
    abortSignal: vi.fn().mockReturnThis(), retry: vi.fn().mockReturnThis(),
    range: async (offset: number) => {
      offsets.push(offset);
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      return {
        count: offset === 0 ? 4702 : null,
        data: Array.from({length: Math.min(800, 4702 - offset)}, (_, i) => ({ id: String(offset+i) })),
      };
    },
  };
  db.from.mockReturnValue({select: () => select});
  const [a,b] = await Promise.all([getPublicCatalog(),getPublicCatalog()]);
  expect(a).toBe(b);
  expect(a).toHaveLength(4702);
  expect(a[4701].id).toBe("4701");
  expect(peak).toBe(3);
  expect(select.retry.mock.calls).toEqual(Array.from({length:6},()=>[false]));
  expect(offsets).toEqual(Array.from({length:6},(_,i)=>800*i));
});

it("rejects a truncated admin inventory without consulting legacy blobs or files", async () => {
  const { getStoreData } = await import("@/lib/store-data");
  db.from.mockClear();
  const page = { order: vi.fn().mockReturnThis(), range: db.range };
  db.from.mockReturnValue({ select: () => page });
  db.range.mockResolvedValueOnce({ count: 4702, data: Array.from({length:1000},(_,id)=>({id})) })
    .mockResolvedValueOnce({ data: Array.from({length:30},(_,i)=>({id:1000+i})) });
  expect(await getStoreData("courses","data/courses.json",null,{freshPrimaryCourses:true})).toBeNull();
  expect(db.from.mock.calls.flat()).toEqual(["marketplace_products","marketplace_products"]);
});

it("never returns backup orders with featured settings in either schema", async () => {
  for (const enabled of ["false", "true"]) {
    vi.resetModules();
    vi.stubEnv("ARKADO_SETTINGS_VIEW",enabled);
    try {
      const { getStoreData } = await import("@/lib/store-data");
      const shared = { featured_exams: [1], new_arrivals: [2], orders: [{id:3}], extra: true };
      const select = vi.fn(() => ({ limit: () => ({ maybeSingle: async () => ({
        data: enabled === "true" ? { featured_collections: shared } : { openai_key: JSON.stringify(shared) },
      }) }) }));
      db.from.mockReturnValue({ select });
      expect(await getStoreData("featured_exams","data/featured_exams.json",{}))
        .toEqual({featured_exams:[1],new_arrivals:[2]});
      expect(select).toHaveBeenCalledWith(enabled === "true" ? "featured_collections" : "openai_key");
    } finally { vi.unstubAllEnvs(); }
  }
});

it("falls back to the full reviewed snapshot if live count metadata is missing", async () => {
  const { isFallbackCatalog } = await import("@/lib/store-data");
  const request = { order: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), retry: vi.fn().mockReturnThis(), range: db.range };
  db.from.mockReturnValue({ select: () => request });
  db.range.mockResolvedValueOnce({ count: null, data: [{ id: "partial" }] });
  const rows = await getPublicCatalog();
  expect(isFallbackCatalog(rows)).toBe(true);
  expect(rows).toHaveLength(4702);
});

it("serves the last good rows on a transport failure without retrying or tainting the original", async () => {
  const { isFallbackCatalog } = await import("@/lib/store-data");
  const clock = vi.spyOn(Date, "now").mockReturnValue(5000);
  try {
    const page = { order: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(),
      retry: vi.fn().mockReturnThis(), range: vi.fn()
        .mockResolvedValueOnce({count:1,data:[{id:"fresh"}]})
        .mockResolvedValueOnce({status:0,error:{message:"TimeoutError"}}) };
    db.from.mockReturnValue({select:()=>page});
    const live = await getPublicCatalog();
    clock.mockReturnValue(16000);
    const stale = await getPublicCatalog();
    expect(stale).toEqual(live);
    expect(isFallbackCatalog(stale)).toBe(true);
    expect(isFallbackCatalog(live)).toBe(false);
    clock.mockReturnValue(28000);
    await getPublicCatalog();
    expect(page.range).toHaveBeenCalledTimes(2);
  } finally { clock.mockRestore(); }
});
