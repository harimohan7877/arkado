"use client";

import Link from "next/link";
import SearchBar from "@/components/SearchBar";
import PracticePreview from "./PracticePreview";
import { studentCopy, validSample } from "@/lib/student-ui";
import { categoryIconFor } from "@/lib/category-icons";
import { applySale, getSalePct } from "@/lib/sale-pricing";
import type { Category, StudyKit, Settings } from "@/lib/store-types";

const action =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-3 py-2 text-center text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800 active:scale-[0.98]";

const DEFAULT_SHORTCUTS = [
  ["ssc", "SSC"],
  ["railways", "Railways"],
  ["banking", "Banking"],
  ["rajasthan", "Rajasthan Exams"],
  ["central_teaching", "Teaching"],
  ["upsc", "UPSC"],
] as const;

export default function SearchHero({
  settings,
  categories,
  sampleCourse,
}: {
  settings: Settings | null;
  categories: Category[];
  sampleCourse?: StudyKit;
}) {
  const copy = studentCopy(settings);
  const config = settings?.homepage?.discovery_hero;
  const sample =
    sampleCourse && validSample(sampleCourse.sample_pdf_url) ? sampleCourse : undefined;
  const defaultLabels = new Map<string, string>(DEFAULT_SHORTCUTS);
  const selectedIds = config?.shortcut_ids
    ?.split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const preferredIds = selectedIds?.length ? selectedIds : DEFAULT_SHORTCUTS.map(([id]) => id);
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const activeShortcuts = [...new Set(preferredIds)]
    .filter((id) => categoryById.has(id) && categoryById.get(id)?.is_active !== false)
    .slice(0, 6);

  return (
    <section className="border-b border-stone-200 bg-hero-paper">
      <div className="mx-auto grid max-w-[1200px] items-center gap-5 px-4 py-6 sm:py-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
        <div className="min-w-0">
          <h1 className="max-w-xl text-[32px] font-black leading-[1.1] tracking-tight text-hero-ink min-[380px]:text-[36px] lg:text-[54px] text-balance">
            {copy.heading}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 lg:text-base text-hero-secondary">
            {copy.description}
          </p>
          <div className="mt-5 max-w-2xl">
            <SearchBar placeholder={copy.search_placeholder} />
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex">
            <Link
              href="/exams"
              className={`${action} bg-amber-800 text-white hover:bg-amber-900 sm:min-w-36`}
            >
              {copy.browse_label}
            </Link>
            <Link
              href="/free-mock-tests"
              prefetch={false}
              className={`${action} border border-amber-800 bg-white text-amber-900 hover:bg-amber-50 sm:min-w-44`}
            >
              {copy.mock_label}
            </Link>
          </div>

          {(selectedIds?.length || categories.length > 8) && activeShortcuts.length > 0 && (
            <nav aria-label="Popular exam categories" className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 md:max-w-2xl">
                <h2 className="text-sm font-bold text-hero-ink">{copy.popular}</h2>
                <Link
                  href="/exams"
                  prefetch={false}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-amber-900 underline"
                >
                  {copy.view_categories}
                </Link>
              </div>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:max-w-2xl">
                {activeShortcuts.map((id) => {
                  const Icon = categoryIconFor(id);
                  const name = categoryById.get(id)?.name || id;
                  const label =
                    defaultLabels.get(id) || name.match(/\(([^()]+)\)\s*$/)?.[1] || name;
                  return (
                    <li key={id}>
                      <Link
                        href={`/category/${encodeURIComponent(id)}`}
                        prefetch={false}
                        className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-stone-800 hover:border-amber-700 focus-visible:outline-2 focus-visible:outline-amber-700"
                      >
                        <Icon size={16} className="shrink-0 text-amber-700" />
                        <span>{label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </div>
        <PracticePreview settings={settings} />

        {sample && (
          <aside
            aria-label="Featured PDF sample"
            className="self-start rounded-xl border border-stone-200 bg-white p-5 lg:col-span-2"
          >
            <p className="text-sm font-semibold text-amber-800">Free PDF sample</p>
            <h2 className="mt-2 text-lg font-bold text-stone-900">{sample.title}</h2>
            <p className="mt-2 text-sm text-stone-600">
              {[sample.language, sample.format].filter(Boolean).join(" · ")}
            </p>
            {sample.price > 0 && (
              <p className="mt-2 text-sm font-semibold text-stone-900">
                Full kit ₹{applySale(sample.price, getSalePct(settings))}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold text-amber-800">
              <a
                href={sample.sample_pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center hover:underline"
              >
                View PDF Sample <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <Link
                href={`/course/${encodeURIComponent(sample.slug || sample.id)}`}
                className="inline-flex min-h-11 items-center hover:underline"
              >
                View full kit
              </Link>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
