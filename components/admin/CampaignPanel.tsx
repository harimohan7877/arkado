"use client";

import { useState } from "react";
import { campaignLink, channels, paidBySource } from "@/lib/campaigns";
import type { Order } from "./OrdersTab";

export default function CampaignPanel({ orders }: { orders: Order[] }) {
  const [source, setSource] = useState<string>("instagram");
  const [page, setPage] = useState("");
  const [campaign, setCampaign] = useState("");
  const [copied, setCopied] = useState("");
  const link = campaignLink(page, source, campaign);
  const groups = paidBySource(orders);
  const field = "mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm";
  return (
    <details className="rounded-2xl border border-stone-200 bg-white p-5 text-sm">
      <summary className="cursor-pointer font-bold">Campaign links & paid orders by source</summary>
      <p className="mt-4">Paste an existing Arkado exam, category, kit or free test URL. Only the page path is kept.</p>
      <div className="my-3 grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <label>Landing page<input className={field} value={page} placeholder="/free-mock-tests/ssc-cgl" onChange={e=>setPage(e.target.value)} /></label>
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
      </div> : <p>Use a valid page and a campaign name with letters, digits, - or _.</p>}
      <h3 className="mt-5 font-bold">Paid orders · all loaded records</h3>
      <p className="my-2 text-xs text-stone-600">First tagged source in the session. Campaign names are for link analytics only. Missing tags and older orders may be unattributed.</p>
      {groups.length ? <table className="w-full text-left">
        <thead><tr><th>Source</th><th>Orders</th><th>Gross sales</th></tr></thead>
        <tbody>{groups.map(([name,row])=><tr className="border-t border-stone-100" key={name}>
          <td className="py-2">{name}</td><td>{row.count}</td><td>₹{row.amount.toLocaleString("en-IN")}</td>
        </tr>)}</tbody>
      </table> : <p>No paid orders yet.</p>}
    </details>
  );
}
