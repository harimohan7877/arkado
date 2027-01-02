"use client";

import { useRef, useState } from "react";
import Image from "next/image";

interface SamplePageGalleryProps {
  images: readonly string[];
  pdfUrl: string;
  kitTitle: string;
}

/**
 * Zero-load static WebP sample page preview gallery.
 * Uses pre-rendered watermarked CDN images (`loading="lazy"`) and a native
 * `<dialog>` zoom lightbox — zero Supabase calls, zero runtime PDF parsing,
 * zero heavy libraries.
 */
export default function SamplePageGallery({
  images,
  pdfUrl,
  kitTitle,
}: SamplePageGalleryProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  if (!images.length) return null;

  const openPage = (idx: number) => {
    setActiveIdx(idx);
    setIsOpen(true);
    dialogRef.current?.showModal();
  };

  const close = () => {
    setIsOpen(false);
    dialogRef.current?.close();
  };
  const prev = () => setActiveIdx((i) => (i - 1 + images.length) % images.length);
  const next = () => setActiveIdx((i) => (i + 1) % images.length);

  return (
    <div className="space-y-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-bold text-stone-900">
          Real PDF Preview
        </p>
        <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-stone-500">
          Tap to zoom
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {images.map((src, idx) => (
          <button
            key={src}
            type="button"
            onClick={() => openPage(idx)}
            className="group relative aspect-[210/297] w-full cursor-pointer overflow-hidden rounded-xl border border-stone-200 bg-white text-left shadow-xs transition hover:border-amber-400 hover:shadow-sm"
            aria-label={`Zoom sample page ${idx + 1} of ${kitTitle}`}
          >
            <Image
              src={src}
              alt={`${kitTitle} — Sample page ${idx + 1}`}
              fill
              loading="lazy"
              decoding="async"
              unoptimized
              sizes="(max-width: 1024px) 44vw, 180px"
              className="object-cover object-top transition duration-200 group-hover:scale-[1.03]"
            />
            <span className="absolute bottom-1.5 right-1.5 rounded-full bg-stone-900/80 px-2 py-0.5 text-[10px] font-bold text-amber-100">
              Page {idx + 1}
            </span>
          </button>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        aria-label={`Sample PDF pages for ${kitTitle}`}
        onClose={() => {
          setIsOpen(false);
          setActiveIdx(0);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
        className="m-auto max-h-[92dvh] w-[94vw] max-w-2xl overflow-hidden rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-black/70"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-stone-900">
              Sample Page {activeIdx + 1} of {images.length}
            </span>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-bold text-stone-800 hover:bg-stone-100"
            >
              Open Full PDF ↗
            </a>
          </div>
          <button
            type="button"
            onClick={close}
            className="min-h-9 cursor-pointer rounded-lg px-2.5 text-sm font-bold text-stone-700 hover:bg-stone-100"
          >
            Close ×
          </button>
        </div>

        <div className="max-h-[72dvh] overflow-auto bg-stone-100 p-2 sm:p-4">
          <div className="relative mx-auto aspect-[210/297] w-full max-w-[560px] overflow-hidden rounded-lg bg-white shadow-md">
            {isOpen && (
              <Image
                src={images[activeIdx]}
                alt={`${kitTitle} — Sample page ${activeIdx + 1}`}
                fill
                unoptimized
                sizes="(max-width: 768px) 90vw, 560px"
                className="object-contain"
              />
            )}
          </div>
        </div>

        {images.length > 1 && (
          <div className="flex items-center justify-between border-t border-stone-200 px-4 py-2">
            <button
              type="button"
              onClick={prev}
              className="min-h-10 cursor-pointer rounded-xl border border-stone-300 px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-100"
            >
              ← Prev Page
            </button>
            <button
              type="button"
              onClick={next}
              className="min-h-10 cursor-pointer rounded-xl border border-stone-300 px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-100"
            >
              Next Page →
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
