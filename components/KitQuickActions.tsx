"use client";

import { useCart } from "@/components/CartProvider";
import type { CourseBundle } from "@/lib/courses";

export default function KitQuickActions({ course, mockHref }: { course: CourseBundle; mockHref: string }) {
  const { addToCart } = useCart();
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex" aria-label="Kit actions">
      <button
        type="button"
        onClick={() => addToCart(course)}
        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-amber-800 px-3 py-2 text-center text-sm font-bold text-white hover:bg-amber-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
      >
        Buy Kit
      </button>
      <a
        href={mockHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-amber-800 px-3 py-2 text-center text-sm font-bold text-amber-900 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
      >
        Try Free CBT<span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  );
}
