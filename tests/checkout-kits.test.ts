import { expect, it, vi } from "vitest";
import { readCheckoutKits } from "@/lib/store-data";

const query = vi.hoisted(() => ({
  select: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), retry: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: () => query } }));

it("reads only requested IDs and excludes inactive and unpriced kits", async () => {
  query.retry.mockResolvedValueOnce({ data: [
    { id: "one", title: "Test", sale_price: "49", is_active: true, description: '{"drive_url":"fixture"}' },
    { id: "two", is_active: false, sale_price: 100 },
    { id: "three", is_active: true, sale_price: null },
  ] });
  expect(await readCheckoutKits(["one", "two", "three", "one"])).toEqual([
    { id: "one", title: "Test", basePrice: 49, deliveryUrl: "fixture" },
  ]);
  expect(query.in).toHaveBeenCalledWith("id", ["one", "two", "three"]);
  expect(query.eq).toHaveBeenCalledWith("is_active", true);
});

it("rejects a partial checkout read without using snapshot prices", async () => {
  query.retry.mockResolvedValueOnce({data: []}).mockResolvedValueOnce({error: {code:"402"}});
  await expect(readCheckoutKits(Array.from({length:21}, (_,i) => String(i)))).rejects.toThrow("unavailable");
});
