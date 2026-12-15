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
    const select = vi.fn().mockReturnValue({ order, abortSignal: vi.fn().mockReturnThis(), range: db.range });
    db.from.mockReturnValue({ select });
    const row = (id: number) => ({
      id: String(id),
      title: "Study kit",
      description: JSON.stringify({
        drive_url: "private",
        promo_video_url: "private",
        subjects: ["Maths"],
      }),
    });
    db.range
      .mockResolvedValueOnce({ data: Array.from({ length: 300 }, (_, i) => row(i)) })
      .mockResolvedValueOnce({ data: [row(300)] });

    const [first, second] = await Promise.all([getPublicCatalog(), getPublicCatalog()]);
    expect(first).toBe(second);
    expect(await getPublicCatalog()).toBe(first);
    expect(first).toHaveLength(301);
    expect(db.range.mock.calls).toEqual([[0, 299], [300, 599]]);
    expect(order.mock.calls.map(([column]) => column)).toEqual(["created_at", "id", "created_at", "id"]);
    expect(select.mock.calls.every(([columns]) => columns !== "*" && !columns.includes("drive_url"))).toBe(true);
    expect(first[300]).toMatchObject({ id: "300", subjects: ["Maths"] });
    expect(first[300]).not.toHaveProperty("drive_url");
    expect(first[300]).not.toHaveProperty("promo_video_url");
  });

  it("discards partial pages when a subsequent page fails and uses the fallback", async () => {
    db.from.mockClear();
    const productSelect = { order: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), range: db.range };
    db.from.mockImplementation((table: string) => table === "marketplace_products"
      ? { select: () => productSelect }
      : { select: () => ({ limit: () => ({ abortSignal: vi.fn(), maybeSingle: async () => ({
        data: { openrouter_key: JSON.stringify([{ id: "legacy", drive_url: "private" }]) },
      }) }) }) });
    db.range
      .mockResolvedValueOnce({ data: Array.from({ length: 300 }, () => ({ id: "partial" })) })
      .mockResolvedValueOnce({ error: { code: "402" } });

    expect(await getPublicCatalog()).toEqual([{ id: "legacy" }]);
    expect(await getPublicCatalog()).toEqual([{ id: "legacy" }]);
    expect(db.from.mock.calls.map(([table]) => table)).toEqual([
      "marketplace_products", "marketplace_products", "admin_settings",
    ]);
  });
});
