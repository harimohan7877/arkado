import type { ExamIndex } from "./admin-exam-index";
import { orderInstant } from "./order-time";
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

type KitLine = {id:string; title:string};
type KitCount = {title:string; orders:number; inBundles:number};

type Row = {
  order_id: string;
  payment_status: string;
  utm_source?: string;
  amount: number;
  created_at?: string;
  testArchived?: boolean;
  items?: Array<KitLine & {bundle_items?: KitLine[]}>;
};

// Order-level exam_name mirrors the first product title. Only item records
// identify the individual kits, and no per-kit split of a bundle price exists.
function countKits(items: Row["items"], totals: Map<string,KitCount>) {
  if (!Array.isArray(items)) return new Set<string>();
  const counted = new Set<string>();
  const bundled = new Set<string>();
  function add(kit: KitLine, inBundle: boolean) {
    if (typeof kit?.id !== "string" || !/^[a-z0-9_-]{1,200}$/i.test(kit.id) ||
        kit.id.startsWith("bundle-") || typeof kit.title !== "string" || !kit.title.trim()) return;
    const stat = totals.get(kit.id) ?? {title:kit.title.trim(), orders:0, inBundles:0};
    if (!counted.has(kit.id)) stat.orders++;
    if (inBundle && !bundled.has(kit.id)) {
      stat.inBundles++;
      bundled.add(kit.id);
    }
    counted.add(kit.id);
    totals.set(kit.id,stat);
  }
  for (const line of items) {
    if (Array.isArray(line?.bundle_items) && line.bundle_items.length) {
      for (const child of line.bundle_items) add(child,true);
    } else add(line,false);
  }
  return counted;
}

export function campaignSales(orders: readonly Row[], includeCampaign = false, from = "", to = "", index?: ExamIndex) {
  const groups = new Map<string, {count: number; amount: number}>();
  const seen = new Set<string>();
  const kits = new Map<string,KitCount>();
  const exams = new Map<string, {name:string; orders:number}>();
  let withExam = 0;
  let gross = 0, knownSource = 0, withCampaign = 0, withKits = 0;
  // Filter by order creation day in India, independent of the admin's device zone.
  const start = from ? Date.parse(from + "T00:00:00+05:30") : -Infinity;
  const end = to ? Date.parse(to + "T00:00:00+05:30") + 86_400_000 : Infinity;
  for (const o of orders) {
    if (o.testArchived || o.payment_status !== "paid" || !o.order_id || seen.has(o.order_id)) continue;
    if (from || to) {
      const created = Date.parse(orderInstant(o.created_at ?? ""));
      if (!(created >= start && created < end)) continue;
    }
    seen.add(o.order_id);
    const ids = countKits(o.items,kits);
    if (ids.size) withKits++;
    if (index?.size) {
      const counted = new Set<string>();
      for (const id of ids) {
        const exam = index.get(id);
        if (!exam || counted.has(exam.id)) continue;
        counted.add(exam.id);
        const entry = exams.get(exam.id) ?? {name:exam.name,orders:0};
        entry.orders++;
        exams.set(exam.id,entry);
      }
      if (counted.size) withExam++;
    }
    const { source, campaign } = parseTag(o.utm_source ?? "");
    if (channels.some(c => c === source)) knownSource++;
    if (campaign) withCampaign++;
    gross += o.amount;
    const name = includeCampaign && campaign ? source + " · " + campaign : source;
    const row = groups.get(name) ?? {count: 0, amount: 0};
    row.count++;
    row.amount += o.amount;
    groups.set(name, row);
  }
  const rows = Array.from(groups).sort((a,b) => b[1].amount - a[1].amount);
  const bestSellers = [...kits].sort((a,b) =>
    b[1].orders-a[1].orders || a[1].title.localeCompare(b[1].title)
  ).slice(0,10);
  const topExams = [...exams].sort((a,b) =>
    b[1].orders-a[1].orders || a[1].name.localeCompare(b[1].name)
  ).slice(0,10);
  return {rows, topExams, withExam, paid: seen.size, gross, knownSource, withCampaign, withKits, bestSellers};
}

export function paidBySource(orders: Row[], includeCampaign = false) {
  return campaignSales(orders, includeCampaign).rows;
}
