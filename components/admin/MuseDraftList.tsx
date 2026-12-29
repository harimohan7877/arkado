"use client";
import { useState } from "react";

type Draft = { slug: string; title: string; summary: string; exam_id: string; created_at: string };
export default function MuseDraftList() {
  const [list, setList] = useState<{ page: number; rows: Draft[]; more: boolean }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function load(page: number) {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/admin/muse-drafts?page=" + page, { cache: "no-store" });
      if (!res.ok) throw Error();
      setList({ ...(await res.json()), page });
    } catch {
      setFailed(true);
      setList(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-900">
      <h3 className="font-bold">Muse drafts · unpublished</h3>
      <button type="button" disabled={busy} onClick={() => load(1)} className="min-h-11 underline">
        {busy ? "Loading…" : "Review drafts"}
      </button>
      {failed && <p role="alert">Draft queue unavailable.</p>}
      {list && (
        <>
          <p>Page {list.page} · Check the live catalog before using a draft.</p>
          {!list.rows.length && <p>No drafts found.</p>}
          {list.rows.map((d) => (
            <article className="break-words border-t py-3" key={d.slug}>
              <strong>{d.title}</strong>
              <p>{d.summary}</p>
              <small>
                Exam {d.exam_id} · {d.slug} ·{" "}
                {new Date(d.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
              </small>
            </article>
          ))}
          <div className="flex gap-4">
            {list.page > 1 && (
              <button
                type="button"
                disabled={busy}
                className="min-h-11 underline"
                onClick={() => load(list.page - 1)}
              >
                Previous
              </button>
            )}
            {list.more && (
              <button
                type="button"
                disabled={busy}
                className="min-h-11 underline"
                onClick={() => load(list.page + 1)}
              >
                Next
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
