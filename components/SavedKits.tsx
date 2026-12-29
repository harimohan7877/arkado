"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { changeBookmark, savedKits, subscribe, type Bookmark } from "@/lib/saved-kits";
import type { studentDefaults } from "@/lib/student-ui";

const empty: Bookmark[] = [];
const initial = () => empty;
type Copy = typeof studentDefaults;

export function BookmarkButton({ kit, copy }: { kit: Bookmark; copy: Copy }) {
  const saved = useSyncExternalStore(
    subscribe,
    () => savedKits().some((b) => b.id === kit.id),
    () => false
  );
  const [message, setMessage] = useState("");
  const label = saved ? copy.remove_saved : copy.save_kit;
  return (
    <>
      <button
        type="button"
        aria-label={label + " · " + kit.title}
        aria-pressed={saved}
        title={label}
        onClick={() => {
          const result = changeBookmark(kit, !saved);
          setMessage(
            result === "full" ? copy.saved_full : result === "error" ? copy.saved_error : ""
          );
        }}
        className="grid size-11 shrink-0 place-items-center rounded-xl border border-stone-300 text-orange-900 hover:bg-orange-50 aria-pressed:bg-orange-100"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill={saved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path d="M6 3h12v18l-6-4-6 4z" />
        </svg>
      </button>
      {message && (
        <span role="alert" className="col-span-2 text-xs text-red-800">
          {message}
        </span>
      )}
    </>
  );
}

export function SavedKits({ copy }: { copy: Copy }) {
  const items = useSyncExternalStore(subscribe, savedKits, initial);
  const [failed, setFailed] = useState(false);
  if (!items.length) return null;
  return (
    <details className="mb-4 rounded-xl border border-stone-200 bg-white px-4">
      <summary className="cursor-pointer py-3 text-sm font-bold">
        {copy.saved_kits} ({items.length})
      </summary>
      {failed && <p role="alert">{copy.saved_error}</p>}
      <ul className="max-h-72 overflow-auto divide-y divide-stone-100">
        {items.map((kit) => (
          <li key={kit.id} className="flex items-center gap-2 text-sm">
            <Link
              prefetch={false}
              className="min-w-0 flex-1 break-words py-3 hover:underline"
              href={"/course/" + kit.slug}
            >
              {kit.title}
            </Link>
            <button
              type="button"
              className="size-11 shrink-0 text-xl text-stone-600"
              aria-label={copy.remove_saved + " · " + kit.title}
              onClick={() => setFailed(changeBookmark(kit, false) !== "ok")}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
