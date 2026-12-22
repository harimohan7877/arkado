import { supabaseAdmin } from "./supabase";
import { completePhonePeOrder } from "./order-completion";
import { notifyPaymentReview } from "./notify";

type Job = { merchant: string; task: "review" | "verify"; attempt: number };
const validId = /^ARK-\d{4}-[A-Z0-9]{8}$/;

export async function recoverPayments(mode: "dry-run" | "live") {
  const report = { mode, eligible: 0, checks: 0, confirmed: 0, alerts: 0, errors: 0 };
  const { data, error } = await supabaseAdmin
    .rpc("arkado_recovery_batch", { dry_run: mode === "dry-run" })
    .abortSignal(AbortSignal.timeout(6000))
    .retry(false);
  if (error || !Array.isArray(data) || data.length > 4) throw Error("Batch unavailable");
  report.eligible = data.length;
  if (mode === "dry-run") return report;
  const seen = new Set<string>();
  for (const job of data as Job[]) {
    try {
      if (
        !job ||
        !validId.test(job.merchant) ||
        seen.has(job.merchant) ||
        !Number.isInteger(job.attempt) ||
        job.attempt < 1
      )
        throw Error();
      const id = job.merchant;
      seen.add(id);
      if (job.task === "verify" && job.attempt <= 3) {
        report.checks++;
        const result = await completePhonePeOrder(id, { requirePrimary: true, recovery: true });
        if (!result.ok) report.errors++;
        else if (result.state === "COMPLETED") report.confirmed++;
        continue;
      }
      if (job.task !== "review" || job.attempt > 2) throw Error();
      const current = await supabaseAdmin
        .from("marketplace_orders")
        .select("payment_status,delivery_status")
        .eq("razorpay_order_id", id)
        .maybeSingle();
      if (current.error || !current.data) throw Error();
      const { payment_status: pay, delivery_status: delivery } = current.data;
      if (
        !["pending", "paid"].includes(pay) ||
        !["pending", "pending_link", "processing"].includes(delivery)
      )
        continue;
      if (!(await notifyPaymentReview(id, pay === "paid", delivery))) throw Error();
      report.alerts++;
      const ack = await supabaseAdmin.rpc("arkado_recovery_warned", { mid: id });
      if (ack.error) throw Error();
    } catch {
      report.errors++;
    }
  }
  return report;
}
