"use client";
import { practiceLaunch } from "@/lib/free-mocks/library";
import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { readLocal, saveLocal, type Summary } from "@/lib/study-progress";
import { studentCopy } from "@/lib/student-ui";
import { progressFor, recommend, type Practice } from "@/lib/practice-dashboard";
import type { Settings } from "@/lib/store-types";
import PracticeBadge, { Glyph } from "./PracticeBadge";
import { isPaperCbtKey, parsePaperCbt } from "@/lib/free-mocks/papers";

export default function PracticeList({
  mocks,
  settings,
  compact = false,
  exam = "",
  favourites = [],
}: {
  mocks: Practice[];
  settings: Settings | null;
  compact?: boolean;
  exam?: string;
  favourites?: string[];
}) {
  const [filter, setFilter] = useState("all");
  const [group, setGroup] = useState("");
  const [progress, setProgress] = useState<Record<string, ReturnType<typeof progressFor>>>({});
  const copy = studentCopy(settings);
  const sync = useCallback(() => {
    const now = Date.now();
    setProgress(
      Object.fromEntries(
        mocks.map((m) => [
          m.id,
          progressFor(
            m,
            readLocal("attempt:" + m.id, null),
            readLocal<Summary | null>("score:" + m.id, null),
            now
          ),
        ])
      )
    );
  }, [mocks]);
  useEffect(() => {
    const load = () => sync();
    load();
    window.addEventListener("pageshow", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("pageshow", load);
      window.removeEventListener("storage", load);
    };
  }, [sync]);
  useEffect(() => {
    const deadlines = Object.values(progress).flatMap((p) =>
      p.active && p.deadline ? [p.deadline] : []
    );
    if (!deadlines.length) return;
    const timer = setTimeout(
      sync,
      Math.min(86400000, Math.max(1, Math.min(...deadlines) - Date.now()))
    );
    return () => clearTimeout(timer);
  }, [progress, sync]);
  const active = new Set(mocks.filter((m) => progress[m.id]?.active).map((m) => m.id));
  const papers =
    compact && exam && !group
      ? [
          ...new Map(
            Object.entries(settings?.paper_cbts ?? {}).flatMap(([key, value]) => {
              if (!isPaperCbtKey(key) || key.split(":")[1] !== exam) return [];
              const p = parsePaperCbt(value);
              return p ? [[p.href, p] as const] : [];
            })
          ).values(),
        ].slice(0, 2)
      : [];
  const completed = new Set(mocks.filter(m => progress[m.id]?.score).map(m => m.id));
  const entries = compact
    ? recommend(mocks, exam, active, group, favourites, completed).slice(0, 3 - papers.length)
    : mocks.filter(
        (m) =>
          filter === "all" || (filter === "done" ? !!progress[m.id]?.score : !progress[m.id]?.score)
      );
  const latest = compact && !group && settings?.homepage?.discovery_hero?.personal !== false
    ? mocks.flatMap(m => {
        const score = progress[m.id]?.score;
        return score && Number.isFinite(score.date) ? [{m, score}] : [];
      }).sort((a,b) => b.score.date - a.score.date)[0]
    : undefined;
  const grid = compact ? "lg:grid-cols-3" : "lg:grid-cols-2";
  const card =
    "flex h-full min-w-0 flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 sm:gap-5 sm:min-h-[265px] shadow-[0_3px_12px_#29160605] transition hover:border-orange-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-orange-700 sm:p-5";
  const action =
    "flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-linear-to-r from-[#bb4400] to-[#b63c04] px-3 text-base font-bold text-white transition hover:brightness-90";
  function heading(label: string, title: string) {
    return (
      <span className="flex items-center gap-3 lg:gap-4">
        <PracticeBadge group={label} />
        <span className="min-w-0">
          <span className="block text-[13px] lg:text-sm font-bold uppercase tracking-wide text-orange-800">
            {label}
          </span>
          <strong className="mt-1 block text-[20px] sm:text-xl lg:text-[24px] leading-[1.17] tracking-tight text-stone-950 [overflow-wrap:anywhere]">
            {title}
          </strong>
        </span>
      </span>
    );
  }
  return (
    <>
      {compact && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[26px] max-[360px]:text-[22px] font-bold tracking-tight text-stone-950 sm:text-4xl">
              {copy.practice}
            </h2>
            <Link
              href="/free-mock-tests"
              prefetch={false}
              className="inline-flex min-h-11 shrink-0 items-center text-sm sm:text-lg font-bold text-orange-800"
            >
              {copy.view_all_tests} →
            </Link>
          </div>
          {latest && (
            <Link href={"/free-mock-tests/"+latest.m.id} prefetch={false}
              className="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-xl bg-stone-100 px-3 py-2 text-sm hover:bg-orange-50">
              <span className="min-w-0">{copy.latest_result} · {latest.m.name}</span>
              <strong className="shrink-0 text-orange-900">{Number(latest.score.score.toFixed(2))}/{latest.score.maximum} →</strong>
            </Link>
          )}
          <div className="mt-1 flex gap-1 overflow-x-auto pb-1 sm:mt-5 sm:gap-3">
            {["", ...new Set(mocks.map((m) => m.group))].map((g) => (
              <button
                type="button"
                key={g}
                aria-pressed={g === group}
                onClick={() => setGroup(g)}
                className="min-h-9 sm:min-h-11 shrink-0 rounded-full border border-stone-200 px-2 min-[380px]:px-2.5 text-xs min-[380px]:text-[13px] sm:text-base font-medium hover:border-stone-500 aria-pressed:border-stone-900 aria-pressed:bg-stone-900 aria-pressed:text-white sm:px-5"
              >
                {g || copy.all}
              </button>
            ))}
          </div>
        </>
      )}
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
                  sync();
                  setFilter("all");
                }
              }}
            >
              {copy.reset}
            </button>
          )}
        </div>
      )}

      <ul className={"mt-3 grid gap-3 sm:mt-7 sm:grid-cols-2 sm:gap-5 " + grid}>
        {papers.map((p) => (
          <li key={p.href}>
            <a href={practiceLaunch(p.href)} className={card}>
              {heading(copy.exam_papers, p.title)}
              {p.language && <span className="text-sm uppercase text-stone-600">{p.language}</span>}
              <span className={action + " mt-auto"}>{copy.try_demo} →</span>
            </a>
          </li>
        ))}
        {entries.map((m, i) => {
          const p = progress[m.id],
            score = p?.score;
          const label = p?.active
            ? copy.resume
            : p?.deadline
              ? copy.view_score
              : score
                ? copy.retake_test
                : copy.start_test;
          return (
            <li
              key={m.id}
              className={
                compact && !group && i + papers.length >= 2 ? "hidden min-w-0 lg:block" : "min-w-0"
              }
            >
              <Link href={"/free-mock-tests/" + m.id} prefetch={false} className={card}>
                {heading(m.group, m.name)}
                {compact && !group && !papers.length && i === 0 && !p?.deadline && !score &&
                  (exam === m.examId || favourites.includes(m.examId) || (!exam && !favourites.length && completed.size > 0)) &&
                  <span className="text-sm font-semibold text-emerald-800">{copy.next_practice}</span>}
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] min-[380px]:ml-[76px] sm:ml-0 sm:mt-auto sm:text-base text-stone-800">
                  <span className="flex items-center gap-2">
                    <Glyph path="M6 3h8l4 4v14H6ZM14 3v5h4M9 12h6m-6 4h4" />
                    {m.count} {copy.questions}
                  </span>
                  <span className="flex items-center gap-2 border-l border-stone-200 pl-4">
                    <Glyph path="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2" />
                    {m.minutes} {copy.minutes_short}
                  </span>
                </span>
                {score && (
                  <span className="text-sm font-medium text-stone-700">
                    {copy.results} {Number(score.score.toFixed(2))}/{score.maximum}
                    {Number.isFinite(score.accuracy) && (
                      <>
                        {" "}
                        · {copy.accuracy} {score.accuracy}%
                      </>
                    )}
                  </span>
                )}
                <span className={action + " mt-auto"}>
                  {label} <span aria-hidden="true">{score && !p.deadline ? "↻" : "→"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {!entries.length && !papers.length && (
        <p role="status" className="py-3 text-sm">
          {copy.no_tests}
        </p>
      )}
    </>
  );
}
