// A dedicated Cloudflare scheduled Worker. No public fetch handler.
const worker = {
  async scheduled(_event, env) {
    if (!env.RECOVERY_SECRET || env.RECOVERY_SECRET.length < 32)
      throw new Error("Missing job secret");
    const response = await fetch("https://www.arkado.store/api/internal/payment-recovery", {
      method: "POST",
      redirect: "error",
      headers: { Authorization: "Bearer " + env.RECOVERY_SECRET },
    });
    if (!response.ok) throw new Error("Recovery job failed: " + response.status);
    const report = await response.json();
    if (report.mode !== "live" || report.errors) throw new Error("Review recovery logs");
  },
};
export default worker;
