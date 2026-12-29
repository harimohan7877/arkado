"use client";
import { useState } from "react";
import type { MusePolicy } from "@/lib/muse-access";

const labels={
  orders:"Pending kit details, acknowledgement, links and delivery",
  catalog:"Public catalog and sample coverage",
  queue:"Paid pending order IDs",
  sales:"Today's paid gross sales",
  drafts:"Submit kit drafts for review",
};
type Scope=keyof typeof labels;
type Result={managed:boolean;allowed:Scope[];policy?:MusePolicy};

export default function MuseAccess(){
  const [data,setData]=useState<Result>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const policy=data?.policy;
  async function request(change?:MusePolicy|{action:"stop"}){
    if(busy) return;
    if(change && !("action" in change) && !confirm(change.stopped?"Save permissions while paused?":"Apply these permissions and allow Muse API access?")) return;
    setBusy(true);
    setMessage("");
    try {
      const response=await fetch("/api/admin/muse-access",change?{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(change)
      }:{cache:"no-store"});
      if(!response.ok) throw Error();
      setData(await response.json());
      if(change) setMessage("Saved. Check the status below.");
    } catch {
      setData(undefined);
      setMessage("Access status unknown. Reload permissions before trying again.");
    } finally { setBusy(false); }
  }
  return <section className="mt-6 max-w-3xl rounded-2xl border border-stone-200 bg-white p-5 text-stone-900">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">AI assistant · Muse</h2>
      <button className="min-h-11 font-semibold text-amber-900 underline" disabled={busy} onClick={()=>request()}>{data?"Reload":"View permissions"}</button>
    </div>
    <p role="status" className="text-sm">{message}</p>
    {data && !data.managed && <p>Dashboard controls are off. Environment permissions only · {data.allowed.join(", ")||"none"}.</p>}
    {data && policy && <>
      <div className="my-3 flex flex-wrap items-center justify-between gap-3">
        <strong>Revision {policy.revision} · {policy.stopped?"Paused":"Permissions enabled"}</strong>
        <button disabled={busy} className="min-h-11 rounded-lg bg-red-800 px-4 font-bold text-white" onClick={()=>request({action:"stop"})}>Stop Muse API</button>
      </div>
      <p className="text-sm text-stone-600">Stopping blocks new Muse requests. Payment recovery and alert emails continue. Handle pending kits manually while paused.</p>
      <fieldset disabled={busy} className="my-3 divide-y divide-stone-100">
        {(Object.keys(labels) as Scope[]).map(scope=><label key={scope} className="flex min-h-12 items-center gap-3 py-2 text-sm">
          <input type="checkbox" className="size-5 shrink-0 accent-amber-800" checked={policy[scope]} disabled={!data.allowed.includes(scope) && !policy[scope]}
            onChange={e=>setData({...data,policy:{...policy,[scope]:e.target.checked}})}/>
          {labels[scope]} {!data.allowed.includes(scope) && <span>· Blocked by environment</span>}
        </label>)}
      </fieldset>
      <button disabled={busy} className="min-h-11 rounded-lg bg-stone-900 px-4 font-bold text-white" onClick={()=>request(policy)}>Save permissions</button>
      {policy.stopped && <button disabled={busy} className="ml-3 min-h-11 underline" onClick={()=>request({...policy,stopped:false})}>Save and resume</button>}
    </>}
  </section>;
}
