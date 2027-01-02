"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSettings } from "@/lib/store-hooks";
import {
  getFestivalOffer,
  activeBundleDiscountPercent,
  isFestivalSaleLive,
} from "@/lib/default-settings";
import { useSiteSale } from "@/lib/sale-pricing";

/**
 * Site-wide sale banner — renders at the very top of every page
 * (mounted in app/layout.tsx). Admin-managed via Settings → फेस्टिवल ऑफर:
 * badge / headline / subheadline / CTA text, bundle-only or site-wide
 * discount %, and the end date-time that drives the live countdown.
 * Shows only while a real discount % is live; auto-hides when the sale
 * expires, is disabled, or is dismissed (per sale).
 */

const GOLD_GRADIENT =
  "linear-gradient(180deg, #FFF0A8 0%, #F5C55B 50%, #C98A2B 100%)";

function Firework({ className }: { className?: string }) {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6;
    const inner = 6;
    const outer = i % 2 === 0 ? 30 : 22;
    return {
      x1: 32 + inner * Math.cos(angle),
      y1: 32 + inner * Math.sin(angle),
      x2: 32 + outer * Math.cos(angle),
      y2: 32 + outer * Math.sin(angle),
    };
  });
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`pointer-events-none absolute ${className || ""}`}
      fill="none"
      stroke="#FFD15C"
      strokeWidth="1.6"
      strokeLinecap="round"
    >
      {rays.map((r, i) => (
        <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} />
      ))}
      <circle cx="32" cy="32" r="2" fill="#FFD15C" stroke="none" />
    </svg>
  );
}

function useCountdown(endsAt: string) {
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    if (!endsAt) {
      setRemainingMs(null);
      return;
    }
    const end = new Date(endsAt).getTime();
    if (!Number.isFinite(end)) {
      setRemainingMs(null);
      return;
    }
    const tick = () => setRemainingMs(Math.max(0, end - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  return remainingMs;
}

export default function OfferStrip() {
  const { settings } = useSettings();
  const { pct: salePct } = useSiteSale();
  const [dismissed, setDismissed] = useState(false);

  const offer = getFestivalOffer(settings);
  const bundlePct = activeBundleDiscountPercent(offer);
  const pct = bundlePct || salePct;
  const remainingMs = useCountdown(offer.sale_ends_at);

  useEffect(() => {
    try {
      const key = `offer-strip-dismissed:${offer.sale_ends_at || "none"}`;
      setDismissed(localStorage.getItem(key) === "1");
    } catch {
      setDismissed(false);
    }
  }, [offer.sale_ends_at]);

  const live = offer.enabled && isFestivalSaleLive(offer) && pct > 0;
  const expired = remainingMs !== null && remainingMs <= 0;
  if (!live || !offer.strip_enabled || dismissed || expired) {
    return null;
  }

  const dismiss = () => {
    try {
      localStorage.setItem(`offer-strip-dismissed:${offer.sale_ends_at || "none"}`, "1");
    } catch {}
    setDismissed(true);
  };

  const fill = (tpl: string) => (tpl || "").replaceAll("{pct}", String(pct));

  const totalSec = Math.floor((remainingMs ?? 0) / 1000);
  const tiles = [
    { value: Math.floor(totalSec / 86400), label: "DAYS" },
    { value: Math.floor((totalSec % 86400) / 3600), label: "HRS" },
    { value: Math.floor((totalSec % 3600) / 60), label: "MIN" },
    { value: totalSec % 60, label: "SEC" },
  ];
  const showCountdown = Boolean(offer.sale_ends_at);
  const countdownReady = remainingMs !== null;

  return (
    <div
      role="region"
      aria-label={fill(offer.badge_text) || "Sale offer"}
      className="relative z-[60] overflow-hidden"
      style={{
        background:
          "linear-gradient(100deg, #240E04 0%, #5E2809 52%, #7A350C 75%, #2B1205 100%)",
      }}
    >
      {/* Festive backdrop: fireworks + warm bokeh glows (no images) */}
      <Firework className="-top-6 right-[16%] h-24 w-24 opacity-50" />
      <Firework className="-bottom-8 right-[42%] hidden h-20 w-20 opacity-35 sm:block" />
      <Firework className="-top-4 left-[38%] hidden h-16 w-16 opacity-30 md:block" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(255,209,92,0.28) 0%, rgba(255,209,92,0) 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[30%] top-0 h-24 w-24 rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(245,197,91,0.18) 0%, rgba(245,197,91,0) 70%)",
        }}
      />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 pr-10 sm:px-6 md:flex-row md:items-center md:justify-between md:gap-6 md:py-3.5">
        {/* Offer block */}
        <div className="min-w-0">
          {offer.badge_text && (
            <span
              className="inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.14em] text-[#2B1205] shadow-[0_0_14px_rgba(255,209,92,0.35)] sm:text-xs"
              style={{ backgroundImage: GOLD_GRADIENT }}
            >
              {fill(offer.badge_text)}
            </span>
          )}
          <div className="mt-1.5 flex items-center gap-2.5 sm:gap-3">
            <span
              className="bg-clip-text text-3xl font-extrabold leading-none tracking-tight text-transparent [filter:drop-shadow(0_1px_1px_rgba(0,0,0,0.45))] sm:text-4xl md:text-5xl"
              style={{ backgroundImage: GOLD_GRADIENT }}
            >
              {fill(offer.headline_big)}
            </span>
            <span className="text-sm font-extrabold uppercase leading-tight text-white sm:text-base md:text-xl">
              {fill(offer.headline_small)}
            </span>
          </div>
          {offer.subheadline && (
            <p className="mt-1 text-xs font-semibold text-[#F7E8C8] sm:text-sm">
              {fill(offer.subheadline)}
            </p>
          )}
        </div>

        {/* Countdown + CTA */}
        <div className="flex items-end justify-between gap-3 md:flex-col md:items-end md:justify-center md:gap-2">
          {showCountdown && (
            <div>
              <p className="mb-1 text-[10px] font-bold tracking-[0.14em] text-[#F5C55B]">
                ENDS IN
              </p>
              <div className="flex gap-1.5" aria-hidden="true">
                {tiles.map((t) => (
                  <div
                    key={t.label}
                    className="w-11 rounded-lg border border-[#C99A45] bg-[rgba(28,11,4,0.82)] py-1.5 text-center sm:w-12"
                  >
                    <div className="text-lg font-extrabold leading-none text-[#F7E8C8] sm:text-xl">
                      {countdownReady ? String(t.value).padStart(2, "0") : "--"}
                    </div>
                    <div className="mt-0.5 text-[9px] font-semibold tracking-[0.12em] text-[#F7E8C8]/80">
                      {t.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {offer.cta_text && (
            <Link
              href={offer.cta_link || "/exams"}
              className="shrink-0 rounded-lg px-4 py-2 text-sm font-bold text-[#2B1205] shadow-[0_0_16px_rgba(255,209,92,0.4)] transition hover:shadow-[0_0_22px_rgba(255,209,92,0.55)] hover:brightness-105 active:scale-[0.97] sm:px-5"
              style={{ backgroundImage: GOLD_GRADIENT }}
            >
              {fill(offer.cta_text)}
            </Link>
          )}
        </div>
      </div>

      <button
        onClick={dismiss}
        aria-label="Close offer banner"
        className="absolute right-2 top-2 cursor-pointer rounded-full p-1.5 text-[#F7E8C8]/85 transition hover:bg-white/15 hover:text-white active:scale-90"
      >
        <svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M2 2l8 8M10 2l-8 8" />
        </svg>
      </button>
    </div>
  );
}
