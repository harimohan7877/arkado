import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/payment/phonepe/create-order/route";

const db = vi.hoisted(() => ({
  insert: vi.fn(), select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(), pay: vi.fn(), write: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: () => db } }));
vi.mock("@/lib/phonepe", () => ({
  hasPhonePeKeys: () => true, getSiteUrl: () => "https://example.test", createPhonePePayment: db.pay,
}));
vi.mock("@/lib/store-data", () => ({
  getStoreData: async (key: string) => key === "orders" ? [] : {},
  setStoreData: db.write,
  readCheckoutKits: async (ids: string[]) => ids.map(id => ({id, title:"Study", basePrice:49, deliveryUrl:""})),
}));

const checkout = (bundle = false) => POST(new NextRequest("https://example.test/api/payment/phonepe/create-order", {
  method:"POST", body:JSON.stringify({name:"Test", phone:"9999999999", email:"test@example.test",
    items:bundle ? [{id:"bundle-exam-1",bundle_items:["a","b"]}] : [{id:"kit"}], totalAmount:bundle ? 93 : 49, terms_accepted:true}),
}));
beforeEach(() => {
  vi.clearAllMocks();
  db.insert.mockResolvedValue({error:null});
  db.pay.mockResolvedValue({redirectUrl:"https://example.test/pay"});
});

it("does not start PhonePe after a failed insert or missing primary read", async () => {
  db.insert.mockResolvedValueOnce({error:{message:"unavailable"}});
  db.maybeSingle.mockResolvedValueOnce({data:null});
  expect((await checkout()).status).toBe(500);
  expect((await checkout()).status).toBe(500);
  expect(db.pay).not.toHaveBeenCalled();
  expect(db.write).not.toHaveBeenCalled();
});

it("starts PhonePe only after reading back the matching pending row", async () => {
  db.maybeSingle.mockImplementation(async () => ({data: db.insert.mock.calls[0][0]}));
  expect((await checkout()).status).toBe(200);
  expect(db.pay).toHaveBeenCalledTimes(1);
  expect(db.pay.mock.calls[0][1]).toBe(49);
});

it("keeps synthetic bundle IDs out of the product foreign key and saves both kits", async () => {
  db.maybeSingle.mockImplementation(async () => ({data: db.insert.mock.calls[0][0]}));
  expect((await checkout(true)).status).toBe(200);
  const inserted = db.insert.mock.calls[0][0];
  expect(inserted.product_id).toBeNull();
  expect(inserted.items[0].id).toBe("bundle-exam-1");
  expect(inserted.items[0].bundle_items).toHaveLength(2);
  expect(db.pay.mock.calls[0][1]).toBe(93);
});

it("does not charge when the legacy items backup cannot be verified", async () => {
  db.insert.mockResolvedValueOnce({error:{message:"items column missing"}});
  db.maybeSingle.mockImplementation(async () => ({data: db.insert.mock.calls[1][0]}));
  expect((await checkout(true)).status).toBe(500);
  expect(db.pay).not.toHaveBeenCalled();
});
