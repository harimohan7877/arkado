import { channels, campaignPattern, parseTag } from "./campaign-tag";
export { channels };

export function campaignLink(path: string, source: string, campaign: string, indexedFiles?: ReadonlySet<string>) {
  try {
    const url = new URL(path.trim(), "https://www.arkado.store");
    const demo = /^\/mock-tests\/([a-z0-9_-]+\.html)$/.exec(url.pathname);
    if (!["https://www.arkado.store", "https://arkado.store"].includes(url.origin) ||
        url.username || url.password || !channels.some(c => c === source) ||
        !(demo && indexedFiles?.has(demo[1])) && !/^\/(?:exams|course|category|free-mock-tests)\/[a-z0-9_-]+\/?$/i.test(url.pathname) ||
        !campaignPattern.test(campaign)) return "";
    const params = new URLSearchParams({utm_source: source, utm_medium: "social", utm_campaign: campaign});
    // Fragments never vary the CDN cache key. The sandboxed result page
    // passes only campaign codes to its paid links, without browser storage.
    if (demo) return `https://www.arkado.store${url.pathname}#${params}`;
    const anchor = url.pathname.startsWith("/exams/") && url.hash === "#free-pdfs" ? url.hash : "";
    return `https://www.arkado.store${url.pathname.replace(/\/$/, "")}?${params}${anchor}`;
  } catch {
    return "";
  }
}

type Row = { order_id: string; payment_status: string; utm_source?: string; amount: number };
export function paidBySource(orders: Row[], includeCampaign = false) {
  const groups = new Map<string, {count: number; amount: number}>();
  const seen = new Set<string>();
  for (const o of orders) {
    if (o.payment_status !== "paid" || !o.order_id || seen.has(o.order_id)) continue;
    seen.add(o.order_id);
    const { source, campaign } = parseTag(o.utm_source ?? "");
    const name = includeCampaign && campaign ? source + " · " + campaign : source;
    const row = groups.get(name) ?? {count: 0, amount: 0};
    row.count++;
    row.amount += o.amount;
    groups.set(name, row);
  }
  return Array.from(groups).sort((a,b) => b[1].amount - a[1].amount);
}
