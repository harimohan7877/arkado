"use client";
import { useState } from "react";
import { useCart } from "./CartProvider";
import type { StudyKit } from "@/lib/store-types";
import { finalItemPrice, useSiteSale } from "@/lib/sale-pricing";
import { studentCopy } from "@/lib/student-ui";
import { useSettings } from "@/lib/store-hooks";

export default function KitBuilder({ kits, fullBundle }: { kits: StudyKit[]; fullBundle?: StudyKit }) {
  const { checkoutSelection } = useCart();
  const { pct } = useSiteSale();
  const { settings } = useSettings();
  const copy = studentCopy(settings);
  const [ids, setIds] = useState<string[]>([]);
  const choices = Array.from(
    new Map(
      kits
        .filter((k) => k.is_active && k.price > 0 && !String(k.id).startsWith("bundle-"))
        .map((k) => [k.id, k])
    ).values()
  );
  if (choices.length < 2) return null;
  const selected = choices.filter((k) => ids.includes(k.id));
  // Explicitly choosing every included kit should cost the same as the bundle CTA.
  const checkout = fullBundle && selected.length === choices.length &&
    fullBundle.bundle_items?.length === selected.length &&
    selected.every(kit => fullBundle.bundle_items?.includes(kit.id)) ? [fullBundle] : selected;
  return (
    <details
      id="choose-kits"
      className="scroll-mt-32 my-6 rounded-2xl border border-stone-200 bg-white p-5"
    >
      <summary className="cursor-pointer font-bold text-amber-900">
        {copy.builder} ({choices.length})
      </summary>
      {choices.map((k) => (
        <label
          key={k.id}
          className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-stone-100 py-3 text-sm"
        >
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-amber-800"
            checked={ids.includes(k.id)}
            onChange={(e) =>
              setIds(e.target.checked ? [...ids, k.id] : ids.filter((id) => id !== k.id))
            }
          />
          <span className="flex-1">{k.title}</span>
          <strong>₹{finalItemPrice(k, pct)}</strong>
        </label>
      ))}
      <button
        type="button"
        disabled={!selected.length}
        className="mt-4 min-h-11 rounded-xl bg-amber-800 px-5 font-bold text-white disabled:opacity-50"
        onClick={() => checkoutSelection(checkout)}
      >
        {copy.buy} ({selected.length}) · ₹
        {checkout.reduce((sum, k) => sum + finalItemPrice(k, pct), 0)}
      </button>
    </details>
  );
}
