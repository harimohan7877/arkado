"use client";
import { Children, useState, type ReactNode } from "react";
import { choices, keys, filterKits, type Filters } from "@/lib/kit-filters";

const labels = {
  lang: "Kit language",
  kind: "Kit type",
  topic: "Subject",
  stage: "Exam stage",
  sort: "Sort by",
};
export function KitFilters({
  value,
  onChange,
}: {
  value: Filters;
  onChange: (next: Filters) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filter study kits"
      className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap"
    >
      {keys.map((key) => (
        <select
          key={key}
          aria-label={labels[key]}
          className="min-w-0 min-h-11 rounded-xl border border-stone-300 bg-white px-2 text-sm text-stone-800"
          value={value[key] || ""}
          onChange={(event) => {
            const next = { ...value };
            if (event.target.value) next[key] = event.target.value;
            else delete next[key];
            onChange(next);
          }}
        >
          <option value="">{labels[key]}</option>
          {Object.entries(choices[key]).map(([id, label]) => (
            <option value={id} key={id}>
              {label}
            </option>
          ))}
        </select>
      ))}
      {Object.keys(value).length > 0 && (
        <button
          type="button"
          onClick={() => onChange({})}
          className="min-h-11 px-2 text-sm font-semibold text-amber-900 underline"
        >
          Clear filters
        </button>
      )}
    </div>
  );
}

export function ExamKitGrid({
  kits,
  children,
}: {
  kits: { title: string; language?: string; badge?: string; price: number }[];
  children: ReactNode;
}) {
  const [filters, setFilters] = useState<Filters>({});
  const cards = Children.toArray(children);
  const rows = filterKits(
    kits.map((kit, i) => ({ ...kit, i })),
    filters
  );
  return (
    <>
      <KitFilters value={filters} onChange={setFilters} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {rows.map((row) => cards[row.i])}
      </div>
      {!rows.length && <p role="status">No kits match these filters.</p>}
    </>
  );
}
