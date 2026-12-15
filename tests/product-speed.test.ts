import { beforeEach, expect, it, vi } from "vitest";
import { fetchSingleCourseServer } from "@/lib/seo";

const db = vi.hoisted(() => ({
  select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  abortSignal: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockReturnThis(),
  retry: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: () => db } }));
beforeEach(() => vi.clearAllMocks());

const id = "rrb-ntpc-maths-1000-mcq-book";

it("uses the live product with no private fields and no retries", async () => {
  db.retry.mockResolvedValueOnce({data: {id, sale_price: 72, description: '{"drive_url":"private"}'}});
  const product = await fetchSingleCourseServer(id);
  expect(product?.price).toBe(72);
  expect(product).not.toHaveProperty("drive_url");
  expect(db.select.mock.calls[0][0]).not.toContain("drive_url");
  expect(db.abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  expect(db.retry).toHaveBeenCalledWith(false);
});

it("does not restore an inactive product from the snapshot", async () => {
  db.retry.mockResolvedValueOnce({data: {id, is_active: false}});
  expect(await fetchSingleCourseServer(id)).toBeUndefined();
  expect(db.select).toHaveBeenCalledTimes(1);
});

it("serves snapshot products on DB failure without requesting the catalog", async () => {
  db.retry.mockResolvedValueOnce({error: {code: "402"}}).mockRejectedValueOnce(new Error("offline"));
  expect((await fetchSingleCourseServer(id))?.id).toBe(id);
  expect((await fetchSingleCourseServer("rajasthan-cet"))?.id).toBe("rajasthan-cet-2026-bundle");
  expect(db.select).toHaveBeenCalledTimes(2);
});
