import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as verify } from "@/app/api/admin/orders/[id]/verify/route";
import { POST as send } from "@/app/api/admin/orders/[id]/send-link/route";
import { PUT as note } from "@/app/api/admin/orders/[id]/route";
const f = vi.hoisted(() => ({
  auth: vi.fn(),
  complete: vi.fn(),
  deliver: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/lib/admin-auth", () => ({ verifyAdminSession: f.auth }));
vi.mock("@/lib/order-completion", () => ({ completePhonePeOrder: f.complete }));
vi.mock("@/lib/store-data", () => ({ getStoreData: vi.fn() }));
vi.mock("@/lib/deliver-order", () => ({
  deliverOrder: f.deliver,
  isRealDriveLink: (s: string) => Boolean(s),
  findMissingKitTitles: () => [],
}));
vi.mock("@/lib/supabase", () => ({
  isUUID: () => false,
  supabaseAdmin: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: f.read }) }),
      update: (patch: unknown) => {
        f.update(patch);
        const q = { eq: () => q, select: f.write };
        return q;
      },
    }),
  },
}));
const id = "ARK-2026-ABCDEFGH";
const params = { params: Promise.resolve({ id }) };
const request = (body = {}, origin = "https://www.arkado.store") =>
  new NextRequest("https://www.arkado.store/api/admin/orders/" + id + "/verify", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  f.auth.mockResolvedValue(true);
});
it("denies anonymous, foreign-origin and invalid order checks before contacting PhonePe", async () => {
  f.auth.mockResolvedValueOnce(false);
  expect((await verify(request(), params)).status).toBe(401);
  expect((await verify(request({}, "https://example.com"), params)).status).toBe(403);
  expect((await verify(request(), { params: Promise.resolve({ id: "bad" }) })).status).toBe(400);
  expect(f.complete).not.toHaveBeenCalled();
});
it("uses the live verification path and returns only state", async () => {
  f.complete.mockResolvedValue({
    ok: true,
    state: "COMPLETED",
    deliveredItems: [{ drive_url: "private" }],
  });
  const res = await verify(request(), params);
  expect(f.complete).toHaveBeenCalledWith(id, { requirePrimary: true });
  expect(await res.json()).toEqual({ state: "COMPLETED" });
  expect(res.headers.get("cache-control")).toContain("no-store");
});
it("does not present unavailable verification as successful", async () => {
  f.complete.mockResolvedValue({ ok: false, state: "UNKNOWN", error: "private" });
  expect((await verify(request(), params)).status).toBe(503);
});
it("allows notes without writing payment or delivery fields", async () => {
  expect((await note(request({ payment_status: "paid" }), params)).status).toBe(400);
  expect(f.update).not.toHaveBeenCalled();
  f.write.mockResolvedValue({ data: [{ id }] });
  expect((await note(request({ admin_note: "follow up" }), params)).status).toBe(200);
  expect(f.update).toHaveBeenCalledWith({ admin_note: "follow up" });
});
const row = {
  razorpay_order_id: id,
  customer_email: "example@example.org",
  payment_status: "paid",
  delivery_status: "pending_link",
  items: [{ title: "kit" }],
};
const link = { drive_url: "https://drive.google.com/drive/folders/ABC123" };
it("blocks placeholders, unpaid sends and processing orders", async () => {
  expect((await send(request({ drive_url: "https://drive.google.com" }), params)).status).toBe(400);
  f.read
    .mockResolvedValueOnce({ data: { ...row, payment_status: "pending" } })
    .mockResolvedValueOnce({ data: { ...row, delivery_status: "processing" } });
  for (let i = 0; i < 2; i++) expect((await send(request(link), params)).status).toBe(409);
  expect(f.deliver).not.toHaveBeenCalled();
});
it("only the first operator can claim a pending link", async () => {
  f.read.mockResolvedValue({ data: row });
  f.write.mockResolvedValueOnce({ data: [{ id }] }).mockResolvedValueOnce({ data: [] });
  f.deliver.mockResolvedValue({ ok: true, messageId: "ok" });
  const results = await Promise.all([send(request(link), params), send(request(link), params)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(f.deliver).toHaveBeenCalledTimes(1);
});
