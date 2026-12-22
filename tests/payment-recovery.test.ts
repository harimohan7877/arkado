import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { recoverPayments } from "@/lib/payment-recovery";
import { POST } from "@/app/api/internal/payment-recovery/route";
const f = vi.hoisted(() => ({ rpc: vi.fn(), check: vi.fn(), alert: vi.fn(), lookup: vi.fn() }));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: {
    rpc: f.rpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: f.lookup }) }) }),
  },
}));
vi.mock("@/lib/order-completion", () => ({ completePhonePeOrder: f.check }));
vi.mock("@/lib/notify", () => ({ notifyPaymentReview: f.alert }));
vi.mock("@/lib/phonepe", () => ({ hasPhonePeKeys: () => true }));
const job = { merchant: "ARK-2026-TEST1234", task: "verify", attempt: 1 };
function batch(data: unknown[]) {
  f.rpc.mockReturnValueOnce({ abortSignal: () => ({ retry: async () => ({ data }) }) });
}
const key = "x".repeat(40);
const req = (token = key) =>
  new Request("https://www.arkado.store/api/internal/payment-recovery", {
    method: "POST",
    headers: { authorization: "Bearer " + token },
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ARKADO_RECOVERY_SECRET", key);
  vi.stubEnv("ARKADO_RECOVERY_MODE", "dry-run");
});
afterEach(() => {
  vi.unstubAllEnvs();
});
it("blocks bad auth and never runs live on preview", async () => {
  expect((await POST(req("wrong"))).status).toBe(401);
  vi.stubEnv("ARKADO_RECOVERY_MODE", "live");
  vi.stubEnv("VERCEL_ENV", "preview");
  expect((await POST(req())).status).toBe(503);
  vi.stubEnv("ARKADO_RECOVERY_MODE", "");
  expect((await POST(req())).status).toBe(404);
  expect(f.rpc).not.toHaveBeenCalled();
});
it("dry run returns counts only and never calls PhonePe or mail", async () => {
  batch([job]);
  const res = await POST(req());
  expect(f.rpc).toHaveBeenCalledWith("arkado_recovery_batch", { dry_run: true });
  const report = await res.json();
  expect(report.eligible).toBe(1);
  expect(JSON.stringify(report)).not.toContain(job.merchant);
  expect(f.check).not.toHaveBeenCalled();
  expect(f.alert).not.toHaveBeenCalled();
});
it("rejects invalid tasks and checks each eligible ID once", async () => {
  batch([
    job,
    job,
    { ...job, merchant: "invalid" },
    { ...job, merchant: "ARK-2026-TEST1235", attempt: 4 },
  ]);
  f.check.mockResolvedValue({ ok: true, state: "COMPLETED" });
  expect(await recoverPayments("live")).toMatchObject({ confirmed: 1, checks: 1, errors: 3 });
  expect(f.check).toHaveBeenCalledWith(job.merchant, { requirePrimary: true, recovery: true });
});
it("alerts admin only for open delivery, never a customer resend", async () => {
  batch([{ ...job, task: "review" }]);
  f.lookup.mockResolvedValue({ data: { payment_status: "paid", delivery_status: "processing" } });
  f.alert.mockResolvedValue(true);
  f.rpc.mockResolvedValue({ error: null });
  expect(await recoverPayments("live")).toMatchObject({ alerts: 1, errors: 0 });
  expect(f.rpc).toHaveBeenLastCalledWith("arkado_recovery_warned", { mid: job.merchant });
  expect(f.check).not.toHaveBeenCalled();
});
it("does not alert on a resolved order", async () => {
  batch([{ ...job, task: "review" }]);
  f.lookup.mockResolvedValue({ data: { payment_status: "paid", delivery_status: "delivered" } });
  await recoverPayments("live");
  expect(f.alert).not.toHaveBeenCalled();
});
it("does not acknowledge rejected mail", async () => {
  batch([{ ...job, task: "review" }]);
  f.lookup.mockResolvedValue({ data: { payment_status: "pending", delivery_status: "pending" } });
  f.alert.mockResolvedValue(false);
  expect(await recoverPayments("live")).toMatchObject({ errors: 1, alerts: 0 });
  expect(f.rpc).toHaveBeenCalledTimes(1);
});
