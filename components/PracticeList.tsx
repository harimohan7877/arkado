"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { readLocal, saveLocal, type Summary } from "@/lib/study-progress";
import { studentCopy } from "@/lib/student-ui";
import { useSettings } from "@/lib/store-hooks";

type Practice = { id: string; name: string; minutes: number; group: string; count: number };
export default function PracticeList({
  mocks,
  compact = false,
}: {
  mocks: Practice[];
  compact?: boolean;
}) {
  const [filter, setFilter] = useState("all");
  const [progress, setProgress] = useState<
    Record<string, { active: boolean; score: Summary | null }>
  >({});
  const { settings } = useSettings();
  const copy = studentCopy(settings);
  useEffect(() => {
    const sync = () =>
      setProgress(
        Object.fromEntries(
          mocks.map(({ id }) => [
            id,
            {
              active: !!readLocal("attempt:" + id, null),
              score: readLocal<Summary | null>("score:" + id, null),
            },
          ])
        )
      );
    sync();
    window.addEventListener("pageshow", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("storage", sync);
    };
  }, [mocks]);
  const entries = mocks.filter(
    (m) =>
      filter === "all" || (filter === "done" ? !!progress[m.id]?.score : !progress[m.id]?.score)
  );
  return (
    <>
      {!compact && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {(["all", "done", "new"] as const).map((mode, i) => (
            <button
              key={mode}
              aria-pressed={filter === mode}
              onClick={() => setFilter(mode)}
              className="min-h-11 rounded-lg border border-stone-200 px-3 aria-pressed:bg-stone-900 aria-pressed:text-white"
            >
              {[copy.all, copy.attempted, copy.unattempted][i]}
            </button>
          ))}
          {Object.values(progress).some((p) => p.score || p.active) && (
            <button
              className="min-h-11 underline"
              onClick={() => {
                if (window.confirm(copy.confirm_reset)) {
                  for (const { id } of mocks) {
                    saveLocal("attempt:" + id, null);
                    saveLocal("score:" + id, null);
                  }
                  setProgress({});
                  setFilter("all");
                }
              }}
            >
              {copy.reset}
            </button>
          )}
        </div>
      )}
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {entries.map((m) => {
          const p = progress[m.id];
          return (
            <li key={m.id}>
              <Link
                href={"/free-mock-tests/" + m.id}
                prefetch={false}
                className="flex h-full flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-4 hover:border-amber-800"
              >
                <span className="flex justify-between text-xs font-bold uppercase tracking-wide text-amber-900">
                  {m.group}
                  <span>↗</span>
                </span>
                <strong>{m.name}</strong>
                <span className="mt-auto text-sm text-stone-600">
                  {m.count} questions · {m.minutes} min
                </span>
                {p?.active && <b className="text-sm text-amber-900">{copy.resume}</b>}
                {p?.score && Number.isFinite(p.score.score) && Number.isFinite(p.score.maximum) && (
                  <span className="text-sm text-emerald-800">
                    {copy.results} {Number(p.score.score.toFixed(2))}/{p.score.maximum}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {!entries.length && (
        <p role="status" className="py-3 text-sm">
          {copy.no_tests}
        </p>
      )}
    </>
  );
}
