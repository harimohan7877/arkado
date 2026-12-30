"use client";
import { useRef } from "react";
import type { StudyKit } from "@/lib/store-types";
import { BookmarkButton } from "./SavedKits";
import { studentCopy } from "@/lib/student-ui";
import { useSettings } from "@/lib/store-hooks";
import { useCart } from "./CartProvider";

export function AddKit({ kit }: { kit: StudyKit }) {
  const { items, openCart, appendKit } = useCart();
  const added = items.some((row) => row.id === kit.id || row.bundle_items?.includes(kit.id));
  const { settings } = useSettings();
  const save = settings && settings.homepage?.discovery_hero?.personal !== false && kit.slug;
  return (
    <div className={save ? "@container grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 w-full" : "w-full"}>
      <button
        type="button"
        className="w-full rounded-xl border border-amber-800 px-1 py-2 text-xs @max-[130px]:text-[11px] leading-tight [overflow-wrap:anywhere] font-bold text-amber-900 min-h-11 hover:bg-amber-50"
        onClick={() => (added ? openCart() : appendKit(kit))}
      >
        {added ? "View cart" : "Add to cart"}
      </button>
      {save && (
        <BookmarkButton
          kit={{ id: kit.id, title: kit.title, slug: save }}
          copy={studentCopy(settings)}
        />
      )}
    </div>
  );
}

export function SamplePreview({ url, shared = false }: { url: string; shared?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const direct = (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-11 items-center justify-center rounded-xl border border-stone-300 px-3 text-sm font-bold"
    >
      {shared ? "Open Exam Sample PDF" : "Open Sample PDF"} ↗
    </a>
  );
  const source = new URL(url);
  if (
    source.origin !== "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev" ||
    !/\.pdf$/i.test(source.pathname)
  )
    return direct;
  return (
    <>
      <button
        type="button"
        className="min-h-11 rounded-xl border border-stone-300 text-sm font-bold"
        onClick={() => {
          const modal = ref.current;
          if (!modal) return;
          modal.showModal();
          modal.querySelector("iframe")!.src = url;
        }}
      >
        {shared ? "Preview exam sample PDF" : "Preview sample PDF"}
      </button>
      <dialog
        aria-label="Sample PDF"
        ref={ref}
        onClose={() => ref.current?.querySelector("iframe")?.removeAttribute("src")}
        className="m-auto w-[94vw] max-w-4xl rounded-2xl p-3 backdrop:bg-black/60"
      >
        <div className="mb-3 flex items-center justify-between">
          {direct}
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="min-h-11 px-3 font-bold"
          >
            Close ×
          </button>
        </div>
        <iframe
          title="Study kit sample"
          className="h-[72dvh] w-full"
          referrerPolicy="no-referrer"
        />
      </dialog>
    </>
  );
}
