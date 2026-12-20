export const channels = ["instagram", "youtube", "facebook", "whatsapp"] as const;

export function campaignLink(path: string, source: string, campaign: string) {
  try {
    const url = new URL(path.trim(), "https://www.arkado.store");
    if (!["https://www.arkado.store", "https://arkado.store"].includes(url.origin) ||
        url.username || url.password || !channels.some(c => c === source) ||
        !/^\/(?:exams|course|category|free-mock-tests)\/[a-z0-9_-]+\/?$/i.test(url.pathname) ||
        !/^[a-z0-9_-]{1,64}$/i.test(campaign)) return "";
    const params = new URLSearchParams({utm_source: source, utm_medium: "social", utm_campaign: campaign});
    return `https://www.arkado.store${url.pathname.replace(/\/$/, "")}?${params}`;
  } catch {
    return "";
  }
}

type Row = { order_id: string; payment_status: string; utm_source?: string; amount: number };
export function paidBySource(orders: Row[]) {
  const groups = new Map<string, {count: number; amount: number}>();
  const seen = new Set<string>();
  for (const o of orders) {
    if (o.payment_status !== "paid" || !o.order_id || seen.has(o.order_id)) continue;
    seen.add(o.order_id);
    const source = o.utm_source?.trim().toLowerCase();
    const name = channels.find(c => c === source) || (source ? "Other tagged" : "Unattributed");
    const row = groups.get(name) ?? {count: 0, amount: 0};
    row.count++;
    row.amount += o.amount;
    groups.set(name, row);
  }
  return Array.from(groups).sort((a,b) => b[1].amount - a[1].amount);
}
