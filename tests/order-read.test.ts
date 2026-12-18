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

it("loads every admin order page, queries the backup once and reads only summary columns for stats", async () => {
  from.mockClear();
  const rows = Array.from({length: 250}, (_, i) => ({id: String(i).padStart(3, "0"), amount: 99}));
  function page(data: object[]) {
    const query = {
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      abortSignal: vi.fn().mockReturnThis(),
      retry: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      then: (resolve: (result: {data: object[]}) => void) => resolve({data}),
    };
    return { query, select: vi.fn(() => query) };
  }
  const first = page(rows);
  const second = page([{id:"250", payment_status:"paid"}]);
  from.mockReturnValueOnce(first).mockReturnValueOnce(second).mockReturnValueOnce({
    select: () => ({limit: () => ({maybeSingle: async () => ({
      data: {openai_key: JSON.stringify({orders: [{order_id:"backup", payment_status:"paid"}]})},
    })})}),
  });
  const info = vi.fn();
  const data = await getStoreData("orders", "data/orders.json", [], {adminOrderView:"summary", onRead:info});
  expect(data).toHaveLength(252);
  expect(first.select.mock.calls).not.toContainEqual(["*"]);
  expect(second.query.gt).toHaveBeenCalledWith("id", "249");
  expect(from.mock.calls.flat()).toEqual(["marketplace_orders", "marketplace_orders", "admin_settings"]);
  expect(info).toHaveBeenCalledWith(expect.objectContaining({source:"primary"}));
});
