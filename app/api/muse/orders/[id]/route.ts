import { museAllowed } from "@/lib/muse-access";
import { timingSafeEqual } from "node:crypto";
import {
  museToken,
  pending,
  orderById,
  customerOf,
  merchantPattern,
  drivePattern,
  addLink,
  approve,
} from "@/lib/muse-kits";
export const dynamic = "force-dynamic";
const buckets = new Map<string, { until: number; hits: number }>();
function limited(key: string, max: number) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.until <= now) {
    if (buckets.size >= 1000) {
      for (const [k, v] of buckets) if (v.until <= now) buckets.delete(k);
      if (buckets.size >= 1000) return true;
    }
    bucket = { hits: 0, until: now + 60000 };
    buckets.set(key, bucket);
  }
  return ++bucket.hits > max;
}
function reply(status: number, body: object) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(status === 429 ? { "Retry-After": "60" } : {}),
    },
  });
}
async function handle(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const token = museToken();
  const expected = Buffer.from("Bearer " + token),
    actual = Buffer.from(req.headers.get("authorization") || "");
  const valid = token && actual.length === expected.length && timingSafeEqual(actual, expected);
  if (
    limited(
      valid ? "authorized" : "ip:" + (req.headers.get("x-vercel-forwarded-for") || "unknown"),
      valid ? 60 : 10
    )
  )
    return reply(429, { error: "Slow down" });
  if (!valid) return reply(401, { error: "Unauthorized" });
  const { id } = await ctx.params;
  if (!merchantPattern.test(id)) return reply(400, { error: "Invalid order ID" });
  if (!await museAllowed("orders")) return reply(403,{error:"Scope disabled"});
  let input;
  if (req.method !== "GET") {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 2048
    )
      return reply(400, { error: "Expected small JSON body" });
    input = await req.json().catch(() => null);
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      (req.method === "PATCH"
        ? Object.keys(input).length !== 2 ||
          typeof input.productId !== "string" ||
          typeof input.driveUrl !== "string" ||
          !drivePattern.test(input.driveUrl)
        : Object.keys(input).length !== 1 || (input.confirmDelivery !== true && input.acknowledge !== true))
    )
      return reply(400, { error: "Invalid body" });
  }
  try {
    const accept = req.method === "POST" && input.acknowledge === true;
    const state = await pending(id, accept);
    if (!state) {
      // Read-only lookup for any order (delivered, unpaid, ...): Muse still
      // needs the customer's WhatsApp number after delivery. Delivery
      // actions above stay limited to paid pending-kit orders.
      if (req.method === "GET") {
        const order = await orderById(id);
        if (order) return reply(200, order);
      }
      return reply(404, { error: "No eligible paid pending-kit order" });
    }
    if (req.method === "GET" || accept)
      return reply(200, {
        orderId: id,
        ...(accept ? { acknowledgedAt: state.row.muse_ack_at } : {}),
        paid: true,
        paymentStatus: state.row.payment_status,
        delivery: "pending_link",
        amountINR: state.row.amount,
        customer: customerOf(state.row),
        kits: state.kits.map((k) => k.info),
      });
    if (req.method === "PATCH")
      return (await addLink(state, input.productId, input.driveUrl))
        ? reply(200, { saved: true })
        : reply(409, { error: "Not a missing kit. Refresh order." });
    return (await approve(id, state))
      ? reply(200, { delivered: true })
      : reply(409, { error: "Missing links or already claimed" });
  } catch {
    return reply(503, { error: "Check admin status before retrying" });
  }
}
export { handle as GET, handle as PATCH, handle as POST };
