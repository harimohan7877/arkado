"use client";

import { getExamIndex, subscribeExamIndex } from "@/lib/admin-exam-index";
import { useMemo, useState, useSyncExternalStore } from "react";
import { campaignLink, channels, campaignSales } from "@/lib/campaigns";
import type { Order } from "./OrdersTab";


const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 });

export default function CampaignPanel({ orders }: { orders: Order[] }) {
  const [source, setSource] = useState<string>("instagram");
  const [page, setPage] = useState("");
  const [campaign, setCampaign] = useState("");
  const [copied, setCopied] = useState("");
  const [indexedFiles, setFiles] = useState<Set<string>>();
  function changePage(value: string) {
    setPage(value);
    if (!indexedFiles && value.includes("/mock-tests/")) {
      void import("@/data/r2-practice.json")
        .then(({default: files}) => setFiles(new Set(files.map(row => row.file))))
        .catch(() => setCopied("load-failed"));
    }
  }
  const link = campaignLink(page, source, campaign, indexedFiles);
  const [byCampaign, setByCampaign] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const index = useSyncExternalStore(subscribeExamIndex, getExamIndex, () => undefined);
  const {rows, topExams, withExam, paid, gross, knownSource, withCampaign, withKits, bestSellers} = useMemo(
    () => campaignSales(orders, byCampaign, from, to, index), [orders, byCampaign, from, to, index]
  );
  const field = "mt-1 min-h-11 min-w-0 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm";
  return (
    <details className="rounded-2xl border border-stone-200 bg-white p-3 sm:p-5 text-sm">
      <summary className="cursor-pointer scroll-mt-32 font-bold">Campaigns, paid orders & best sellers</summary>
      <p className="mt-4">Paste an existing Arkado exam, category, kit or free test URL. For a YouTube CBT, paste its Arkado /mock-tests/ link. Add #free-pdfs to an exam URL to open its sample section when available.</p>
      <div className="my-3 grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <label>Landing page<input className={field} value={page} placeholder="/free-mock-tests/ssc-cgl" onChange={e=>changePage(e.target.value)} /></label>
        <label>Channel<select className={field} value={source} onChange={e=>setSource(e.target.value)}>
          {channels.map(c=><option key={c}>{c}</option>)}
        </select></label>
        <label>Campaign<input className={field} value={campaign} maxLength={64} placeholder="ssc_reel_01" onChange={e=>setCampaign(e.target.value)} /></label>
      </div>
      {link ? <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Campaign URL" className={field} readOnly value={link} onFocus={e=>e.target.select()} />
        <button type="button" className="rounded-lg bg-stone-900 px-4 py-3 text-white" onClick={async()=>{
          try { await navigator.clipboard.writeText(link); setCopied(link); }
          catch { setCopied("manual"); }
        }}>{copied === link ? "Copied" : "Copy link"}</button>
        <a href={link} target="_blank" rel="noopener noreferrer" className="underline">Check page ↗</a>
        {copied === "manual" && <span role="status">Select the URL and copy manually.</span>}
      </div> : <p>{copied === "load-failed" ? "Could not check the test list. Paste the URL again." : "Use a valid page and a campaign name with letters, digits, - or _."}</p>}
      <h3 className="mt-5 font-bold">Sales · loaded orders only</h3>
      <p className="my-2 text-xs text-stone-600">Dates use order creation time in India. Each paid order counts once. Sales are gross, before fees and refunds.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label>From (IST)<input type="date" className={field} value={from} max={to || undefined} onChange={e=>setFrom(e.target.value)} /></label>
        <label>Through (IST)<input type="date" className={field} value={to} min={from || undefined} onChange={e=>setTo(e.target.value)} /></label>
        {(from || to) && <button type="button" className="min-h-11 px-2 underline active:opacity-70" onClick={()=>{ setFrom(""); setTo(""); }}>Clear dates</button>}
      </div>
      {from && to && from > to ? <p role="alert" className="mt-3 text-red-700">Choose an end date on or after the start date.</p> :
        !paid ? <p className="mt-3">No paid orders in this selection.</p> : <>
          <dl className="my-4 grid grid-cols-2 gap-3 border-y border-stone-200 py-3 sm:grid-cols-3">
            {[["Paid orders", paid], ["Gross sales", rupees.format(gross)], ["Average order", rupees.format(gross/paid)]].map(([label,value])=>
              <div key={label}><dt className="text-xs text-stone-600">{label}</dt><dd className="break-words text-lg font-bold tabular-nums">{value}</dd></div>)}
          </dl>
          <p><strong>{knownSource}/{paid}</strong> orders with a recognised channel · <strong>{withCampaign}/{paid}</strong> with a campaign code</p>
          <p className="mt-1 text-xs text-stone-600">First tagged source in the session. Untagged visits and privacy opt-outs may be unattributed. Use campaign codes only, never customer details.</p>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={byCampaign} onChange={e=>setByCampaign(e.target.checked)} />
            Break down by campaign
          </label>
          <dl className="divide-y divide-stone-200 sm:hidden">
            {rows.map(([name,row]) => (
              <div key={name} className="py-3">
                <dt className="font-bold text-stone-900 [overflow-wrap:anywhere]">{name}</dt>
                <dd className="mt-2 grid grid-cols-[auto_1fr_1fr] gap-2 text-xs text-stone-600">
                  {[["Orders",row.count],["Gross sales",rupees.format(row.amount)],["Avg. order",rupees.format(row.amount/row.count)]].map(([label,value]) =>
                    <span key={label}>{label}<strong className="mt-1 block text-sm tabular-nums text-stone-900 [overflow-wrap:anywhere]">{value}</strong></span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <div className="hidden sm:block overflow-x-auto">
          <table className="w-full min-w-80 text-right text-xs tabular-nums sm:text-sm">
            <thead><tr><th className="text-left">{byCampaign ? "Source · Campaign" : "Source"}</th><th>Orders</th><th>Gross sales</th><th>Avg. order</th></tr></thead>
            <tbody>{rows.map(([name,row])=><tr className="border-t border-stone-100" key={name}>
              <th scope="row" className="break-all py-2 text-left font-medium">{name}</th>
              <td>{row.count}</td><td>{rupees.format(row.amount)}</td><td>{rupees.format(row.amount/row.count)}</td>
            </tr>)}</tbody>
          </table>
          </div>
          <h3 className="mt-5 border-t border-stone-200 pt-4 font-bold">Top 10 kits by paid orders</h3>
          <p className="my-2 text-xs text-stone-600">{withKits}/{paid} paid orders have identifiable kits.
            Each kit counts once per order. The bundle column is a subset of the total.</p>
          {bestSellers.length > 0 && <ol className="divide-y divide-stone-200 sm:hidden">
            {bestSellers.map(([id,kit]) => (
              <li key={id} className="py-3">
                <strong className="font-semibold [overflow-wrap:anywhere]">{kit.title}</strong>
                <div className="mt-1 flex flex-wrap gap-x-5 text-xs tabular-nums text-stone-600">
                  <span>Orders <b>{kit.orders}</b></span>
                  <span>In bundles <b>{kit.inBundles}</b></span>
                </div>
              </li>
            ))}
          </ol>}
          {bestSellers.length > 0 && <table className="hidden sm:table w-full table-fixed text-right text-xs tabular-nums sm:text-sm">
            <thead><tr>
              <th className="text-left">Kit</th>
              <th className="w-14 sm:w-20">Orders</th>
              <th className="w-16 sm:w-28">In bundles</th>
            </tr></thead>
            <tbody>{bestSellers.map(([id,kit])=><tr key={id} className="border-t border-stone-100">
              <th scope="row" className="break-words py-2 text-left font-medium">{kit.title}</th>
              <td>{kit.orders}</td>
              <td>{kit.inBundles}</td>
            </tr>)}</tbody>
          </table>}
          {!!index?.size && <>
            <h3 className="mt-5 border-t border-stone-200 pt-4 font-bold">Top 10 exams by paid orders</h3>
            <p className="my-2 text-xs text-stone-600">{withExam}/{paid} orders matched at least one exam in the last catalog loaded in this tab. Each order counts once per matching exam.</p>
            {topExams.length > 0 && <ol className="divide-y divide-stone-100">
              {topExams.map(([id,exam])=><li key={id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 break-words">{exam.name} <small>#{id}</small></span>
                <strong className="tabular-nums">{exam.orders}</strong>
              </li>)}
            </ol>}
          </>}
        </>}
    </details>
  );
}
