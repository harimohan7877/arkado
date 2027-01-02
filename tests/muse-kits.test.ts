import { beforeEach, afterEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), send: vi.fn(), deliver: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock("@/lib/store-data", () => ({}));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: mocks.send }) } }));
vi.mock("@/lib/deliver-order", async (original) => ({
  ...(await original<typeof import("@/lib/deliver-order")>()),
  deliverOrder: mocks.deliver,
}));
import { GET, PATCH, POST } from "@/app/api/muse/orders/[id]/route";
import { alertMuse, customerOf } from "@/lib/muse-kits";
const id = "ARK-2026-ABCDEFGH",
  token = "a".repeat(64),
  link = "https://drive.google.com/file/d/ABCDefghij123456789/view?usp=sharing";
const line = { id: "one", title: "Science", drive_url: "" };
const base = {
  razorpay_order_id: id,
  customer_name: "Test (9876543210)",
  customer_email: "student@example.org",
  amount: 59,
  payment_status: "paid",
  delivery_status: "pending_link",
  items: [{ bundle_items: [line, { id: "two", drive_url: link }] }],
};
let row = structuredClone(base),
  product = { ...line, description: '{"slug":"science"}' };
beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("MUSE_API_TOKEN", token);
  vi.stubEnv("SMTP_USER", "sender@example.org");
  vi.stubEnv("SMTP_PASS", "dummy");
  vi.clearAllMocks();
  row = structuredClone(base);
  product = { ...line, description: '{"slug":"science"}' };
  mocks.send.mockResolvedValue({ accepted: ["ok"] });
  mocks.deliver.mockResolvedValue({ ok: true });
  mocks.from.mockImplementation((table) => {
    const record = table === "marketplace_orders" ? row : product;
    let change: object | undefined;
    const conditions: Record<string, unknown> = {};
    const builder = {
      select() {
        if (!change) return builder;
        if (!Object.entries(conditions).every(([k, v]) => Reflect.get(record, k) === v))
          return { data: [] };
        Object.assign(record, change);
        return { data: [{ id: 1 }] };
      },
      eq(k: string, v: unknown) {
        conditions[k] = v;
        return builder;
      },
      update(v: object) {
        change = v;
        return builder;
      },
      maybeSingle: () => ({ data: structuredClone(row) }),
      in: () => ({ data: [structuredClone(product)] }),
    };
    return builder;
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
});
function call(method: "GET" | "PATCH" | "POST", body?: object, key = token) {
  return { GET, PATCH, POST }[method](
    new Request("https://example.org", {
      method,
      headers: { authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  );
}
it("rejects bad tokens before reads", async () => {
  expect((await call("GET", undefined, "bad")).status).toBe(401);
  expect(mocks.from).not.toHaveBeenCalled();
});
it.each([
  ["pending", "pending_link"],
  ["paid", "delivered"],
  ["paid", "processing"],
])("alert ignores %s/%s but order lookup still returns the customer", async (p, d) => {
  row.payment_status = p;
  row.delivery_status = d;
  await alertMuse(id);
  expect(mocks.send).not.toHaveBeenCalled();
  const res = await call("GET");
  expect(res.status).toBe(200);
  const data = await res.json();
  expect(data.paymentStatus).toBe(p);
  expect(data.delivery).toBe(d);
  expect(data.customer).toMatchObject({ name: "Test", whatsapp: "+919876543210" });
});
it("returns 404 only when the order does not exist", async () => {
  row = null as never;
  expect((await call("GET")).status).toBe(404);
});
it("only reports missing kits, keeps Drive links out, gives Muse the customer contact", async () => {
  await alertMuse(id);
  const mail = mocks.send.mock.calls[0][0];
  expect(mail.subject).toBe("ARKADO PENDING KIT - " + id);
  expect(mail.text).toContain("/course/science");
  expect(mail.text).not.toContain(link);
  expect(mail.to).toBe("harimohan-muse2@muse.ai");
  expect(mail.text).toContain("9876543210");
  expect(mail.text).toContain("student@example.org");
  expect(mail.text).toContain("59");
  const data = await (await call("GET")).text();
  expect(data).toContain("+919876543210");
  expect(data).toContain("student@example.org");
  expect(data).not.toMatch(/drive.google/);
});
it("rejects incomplete bundles, unrelated kits, invalid URLs, overwrites and duplicate approval", async () => {
  const confirm = { confirmDelivery: true };
  expect((await call("POST", confirm)).status).toBe(409);
  expect((await call("PATCH", { productId: "two", driveUrl: link })).status).toBe(409);
  expect(
    (await call("PATCH", { productId: "one", driveUrl: "https://drive.google.com.evil.example/" }))
      .status
  ).toBe(400);
  const patch = { productId: "one", driveUrl: link };
  expect((await call("PATCH", patch)).status).toBe(200);
  expect((await call("PATCH", patch)).status).toBe(409);
  await alertMuse(id);
  expect(mocks.send).not.toHaveBeenCalled();
  await Promise.all([call("POST", confirm), call("POST", confirm)]);
  expect(mocks.deliver).toHaveBeenCalledTimes(1);
  expect(row.items[0].bundle_items[0].drive_url).toBe(link);
});
it("disables alerts without token", async () => {
  vi.stubEnv("MUSE_API_TOKEN", "");
  await alertMuse(id);
  expect(mocks.from).not.toHaveBeenCalled();
});

it("logs a safe order reference on uncertain SMTP failure without duplicating", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    mocks.send.mockRejectedValueOnce(new Error("private@example.org"));
    expect(await alertMuse(id)).toBe(false);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("muse_pending_alert_failed", { orderId: id, reason: "smtp_send" });
  } finally { log.mockRestore(); }
});
it("rechecks eligibility and retries a temporary SMTP refusal once", async () => {
  mocks.send.mockRejectedValueOnce({responseCode: 451});
  expect(await alertMuse(id)).toBe(true);
  expect(mocks.send).toHaveBeenCalledTimes(2);
});
it("never retries after delivery or a permanent rejection", async () => {
  mocks.send.mockImplementationOnce(async () => {
    row.delivery_status = "delivered";
    throw {responseCode: 450};
  });
  expect(await alertMuse(id)).toBe(false);
  expect(mocks.send).toHaveBeenCalledTimes(1);
  row.delivery_status = "pending_link";
  mocks.send.mockRejectedValueOnce({responseCode: 550});
  expect(await alertMuse(id)).toBe(false);
  expect(mocks.send).toHaveBeenCalledTimes(2);
});

it("accepts review in place of GET without approval or delivery, with customer contact", async () => {
  const at = "2026-12-26T04:47:00Z";
  mocks.rpc.mockResolvedValue({data:{...row,muse_ack_at:at}});
  const ack = {acknowledge:true};
  expect((await call("POST", {...ack,confirmDelivery:true})).status).toBe(400);
  expect((await call("POST", ack,"invalid")).status).toBe(401);
  expect(mocks.rpc).not.toHaveBeenCalled();
  const response = await call("POST", ack);
  expect(mocks.rpc).toHaveBeenCalledWith("arkado_muse_accept",{mid:id});
  expect(await response.json()).toMatchObject({acknowledgedAt:at,paid:true,customer:{whatsapp:"+919876543210"}});
  expect(mocks.from).toHaveBeenCalledTimes(1);
  mocks.rpc.mockResolvedValueOnce({data:null});
  expect((await call("POST",ack)).status).toBe(404);
  expect(mocks.deliver).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
});

it("normalizes 11-digit Indian mobile numbers starting with 0", () => {
  expect(customerOf({ customer_name: "Test (09876543210)", customer_email: "a@b.co" }).whatsapp).toBe(
    "+919876543210"
  );
  expect(customerOf({ customer_name: "Test (9876543210)", customer_email: "a@b.co" }).whatsapp).toBe(
    "+919876543210"
  );
  expect(customerOf({ customer_name: "Test (+91 98765 43210)", customer_email: "a@b.co" }).whatsapp).toBe(
    "+919876543210"
  );
});
