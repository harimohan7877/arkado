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

it("keeps pending, legacy and aliased paid rows distinct in the admin list", async () => {
  const rows = [
    { id: "a", merchant_order_id: "A", gateway_transaction_id: "txn", payment_status: "paid" },
    { id: "b", razorpay_order_id: "B", razorpay_payment_id: null, payment_status: "paid" },
    { id: "c", razorpay_order_id: "C", payment_status: "pending" },
  ];
  const query = {
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    abortSignal: vi.fn().mockReturnThis(),
    retry: async () => ({ data: rows }),
  };
  from.mockReturnValueOnce({ select: () => query }).mockReturnValueOnce({
    select: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null }) }) }),
  });
  const data = await getStoreData("orders", "data/orders.json", [], { adminOrderView: "list" });
  expect(data).toHaveLength(3);
  expect(data).toEqual(expect.arrayContaining([
    expect.objectContaining({ order_id: "A", transaction_id: "txn", payment_status: "paid" }),
    expect.objectContaining({ order_id: "B", transaction_id: "", payment_status: "paid" }),
    expect.objectContaining({ order_id: "C", transaction_id: "", payment_status: "pending" }),
  ]));
});
