"use client";

import { useEffect, useState } from "react";

type Row = {id:string;kit_id:string;rating:number;body:string};
const button = "rounded-lg border border-stone-300 px-3 py-2 disabled:opacity-50";

export default function ReviewsTab() {
  const [status,setStatus] = useState("pending");
  const [page,setPage] = useState(1);
  const [revision,setRevision] = useState(0);
  const [rows,setRows] = useState<Row[]>([]);
  const [busy,setBusy] = useState(true);
  const [message,setMessage] = useState("");
  useEffect(()=>{
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      setMessage("");
      setRows([]);
      try {
        const res = await fetch(`/api/admin/reviews?status=${status}&page=${page}`,{signal:controller.signal});
        if (res.status===404) return setMessage("Reviews are disabled. Verify the migration in preview before enabling.");
        if (!res.ok) throw Error();
        const list = await res.json();
        if (!controller.signal.aborted) setRows(list);
      } catch {if (!controller.signal.aborted) setMessage("Could not load reviews. Check your session.");}
      finally {if (!controller.signal.aborted) setBusy(false);}
    }
    void load();
    return ()=>controller.abort();
  },[status,page,revision]);
  async function moderate(id:string,next:string) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/reviews",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,status:next,previous:status})});
      if (!res.ok) throw Error();
      setRevision(v=>v+1);
    } catch {setMessage("Change failed. Refresh and try again.");setBusy(false);}
  }
  return <section className="space-y-4 rounded-xl bg-white p-5 text-sm">
    <h2 className="text-xl font-bold">Verified buyer reviews</h2>
    <p>Publish honest feedback, including critical reviews. Reject spam, private information and abuse.</p>
    <div className="flex flex-wrap gap-2">
      {["pending","published","rejected"].map(s=><button key={s} className={button} disabled={busy || s===status}
        onClick={()=>{setPage(1);setStatus(s);}}>{s}</button>)}
      <button className={button} disabled={busy} onClick={()=>setRevision(v=>v+1)}>Refresh</button>
    </div>
    <p role="status">{busy ? "Working…" : message || (rows.length ? "" : "No reviews on this page.")}</p>
    {rows.map(row=><article key={row.id} className="space-y-2 break-words border-t pt-3">
      <strong>{row.kit_id} · {row.rating}/5</strong>
      <p>{row.body}</p>
      <div className="flex gap-2">
        {status!=="published" && <button disabled={busy} className={button} onClick={()=>moderate(row.id,"published")}>Publish</button>}
        {status!=="rejected" && <button disabled={busy} className={button} onClick={()=>moderate(row.id,"rejected")}>{status==="published"?"Unpublish":"Reject"}</button>}
      </div>
    </article>)}
    <div className="flex items-center gap-3">
      <button disabled={busy || page===1} className={button} onClick={()=>setPage(page-1)}>Previous</button>
      {page}
      <button disabled={busy || rows.length<25} className={button} onClick={()=>setPage(page+1)}>Next</button>
    </div>
  </section>;
}
