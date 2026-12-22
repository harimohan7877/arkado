import { timingSafeEqual } from "node:crypto";
import { recoverPayments } from "@/lib/payment-recovery";
import { hasPhonePeKeys } from "@/lib/phonepe";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(req: Request) {
  const mode = process.env.ARKADO_RECOVERY_MODE;
  const key = process.env.ARKADO_RECOVERY_SECRET;
  const reply = (body: object, status: number) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!key || key.length < 32 || (mode !== "dry-run" && mode !== "live")) return reply({}, 404);
  const expected = Buffer.from("Bearer " + key);
  const provided = Buffer.from(req.headers.get("authorization") || "");
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided))
    return reply({}, 401);
  if (
    mode === "live" &&
    (process.env.VERCEL_ENV !== "production" ||
      process.env.PHONEPE_ENV?.toUpperCase() !== "PRODUCTION" ||
      !hasPhonePeKeys() ||
      !process.env.SMTP_USER ||
      !process.env.SMTP_PASS)
  )
    return reply({}, 503);
  try {
    const report = await recoverPayments(mode);
    if (report.errors) console.error("payment_recovery_attention", report);
    return reply(report, 200);
  } catch {
    console.error("payment_recovery_unavailable");
    return reply({ errors: 1 }, 503);
  }
}
