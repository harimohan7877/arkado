import { beforeEach, afterEach, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), send: vi.fn(), deliver: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock("@/lib/store-data", () => ({}));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: mocks.send }) } }));
vi.mock("@/lib/deliver-order", async (original) => ({
  ...(await original<typeof import("@/lib/deliver-order")>()),
  deliverOrder: mocks.deliver,
}));
import { GET, PATCH, POST } from "@/app/api/muse/orders/[id]/route";
import { alertMuse } from "@/lib/muse-kits";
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
])("ignores %s/%s", async (p, d) => {
  row.payment_status = p;
  row.delivery_status = d;
  await alertMuse(id);
  expect(mocks.send).not.toHaveBeenCalled();
  expect((await call("GET")).status).toBe(404);
});
it("only reports missing kits and keeps links and contacts out of API", async () => {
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
  expect(data).not.toMatch(/9876543210|student@|drive.google/);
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
