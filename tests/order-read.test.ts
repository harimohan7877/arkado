import { expect, it, vi } from "vitest";
import { getStoreData } from "@/lib/store-data";

const from = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from } }));

it("reads the backup once while preserving notes, delivery items and backup-only orders", async () => {
  const orders = [
    { order_id: "first", admin_note: "review", items: [{ id: "kit" }] },
    { order_id: "second", payment_status: "paid" },
  ];
  from.mockReturnValueOnce({select: () => ({order: async () => ({
    data: [{ razorpay_order_id: "first", payment_status: "paid" }],
  })})}).mockReturnValueOnce({select: () => ({limit: () => ({maybeSingle: async () => ({
    data: { openai_key: JSON.stringify({orders}) },
  })})})});
  const data = await getStoreData("orders", "data/orders.json", []);
  expect(data).toHaveLength(2);
  expect(data).toEqual(expect.arrayContaining(orders.map(o => expect.objectContaining(o))));
  expect(from.mock.calls.flat()).toEqual(["marketplace_orders","admin_settings"]);
});
