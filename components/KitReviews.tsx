"use client";

import { useState } from "react";
import { recentRating, reviewInput } from "@/lib/kit-reviews";
import { supabase } from "@/lib/supabase";

type Review = {rating:number;body:string;created_at:string};
const button = "min-h-11 rounded-xl border border-stone-300 px-4 text-sm font-semibold hover:bg-stone-100";
const field = "mt-1 block min-h-11 w-full rounded-lg border border-stone-300 p-2";

export default function KitReviews({kitId}:{kitId:string}) {
  const [rows,setRows] = useState<Review[]>();
  const [loading,setLoading] = useState(false);
  const [failed,setFailed] = useState(false);
  const [sending,setSending] = useState(false);
  const [message,setMessage] = useState("");
  const [writing,setWriting] = useState(false);
  const summary = recentRating(rows ?? []);
  async function load() {
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch("/api/reviews?kit="+encodeURIComponent(kitId));
      if (!response.ok) throw Error();
      setRows(await response.json());
    } catch {setFailed(true);}
    finally {setLoading(false);}
  }

  async function submit(form: FormData) {
    const input = reviewInput({
      kit:kitId, order:String(form.get("order")).trim().toUpperCase(),
      rating:Number(form.get("rating")), body:form.get("body"),
    });
    if (!input) return setMessage("Check the order ID and keep personal details, order numbers and links out of the review.");
    setSending(true);
    setMessage("");
    try {
      const {data:{session}} = await supabase.auth.getSession();
      if (!session) return setMessage("Sign in with your purchase email first.");
      const response = await fetch("/api/reviews",{
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
        body:JSON.stringify(input),
      });
      if (response.ok) {
        setWriting(false);
        setMessage("Thanks! Your review is awaiting moderation.");
      } else {
        const errors:Record<number,string> = {
          400:"Check your order ID and remove links or personal details.",
          401:"Sign in with your verified purchase email.",
          403:"We could not match this kit to a paid, delivered order on your account.",
          409:"This purchase or account already has a review for this kit.",
          429:"Please wait a few seconds before trying again.",
        };
        setMessage(errors[response.status] || "Could not submit. Please try again later.");
      }
    } catch {setMessage("Could not submit. Check your connection.");}
    finally {setSending(false);}
  }

  return <section className="my-6 space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
    <h2 className="text-lg font-bold">Verified buyer reviews</h2>
    <div className="flex flex-wrap gap-2">
      {!rows && <button className={button} disabled={loading} onClick={load}>
        {loading ? "Loading…" : failed ? "Retry loading reviews" : "Read reviews"}
      </button>}
      <button className={button} onClick={()=>setWriting(!writing)} aria-expanded={writing}>{writing ? "Cancel" : "Write a review"}</button>
    </div>
    {rows?.length===0 && <p>No published reviews yet.</p>}
    {summary && <p className="text-sm text-stone-700">
      <strong>{summary.average}/5</strong> · Based on the latest {summary.count} published {summary.count === 1 ? "review" : "reviews"}
    </p>}
    {rows?.map((row,i)=><article key={i} className="border-t border-stone-100 pt-3">
      <p className="text-sm font-bold text-amber-900">{row.rating}/5 · Verified buyer</p>
      <p className="mt-1 break-words">{row.body}</p>
    </article>)}
    {writing && <form className="grid max-w-xl gap-3 text-sm" onSubmit={e=>{e.preventDefault();void submit(new FormData(e.currentTarget));}}>
      <p><a className="underline" href="/auth" target="_blank" rel="noopener noreferrer">Sign in</a> with your purchase email. Reviews are public after moderation. Leave out personal details.</p>
      <label>Order ID (private)<input className={field} required name="order" maxLength={17} placeholder="ARK-2026-XXXXXXXX" /></label>
      <label>Rating<select className={field} required name="rating" defaultValue="">
        <option disabled value="">Choose a rating</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}
      </select></label>
      <label>Your experience<textarea className={field} name="body" required minLength={10} maxLength={500} rows={3} placeholder="What was useful? What could improve?" /></label>
      <button className="min-h-11 rounded-xl bg-amber-800 font-bold text-white" disabled={sending}>{sending?"Submitting…":"Submit review"}</button>
    </form>}
    <p role="status" className="text-sm">{message}</p>
  </section>;
}
