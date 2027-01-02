"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  daysTo,
  istDate,
  scheduleDates,
  upcomingHomepageDates,
  type CalendarCardEntry,
} from "@/lib/exam-calendar";
import { readLocal } from "@/lib/study-progress";
import { studentDefaults } from "@/lib/student-ui";

export function useCalendarDay(initial: string) {
  const [today, setDay] = useState(initial);
  useEffect(() => {
    if (!initial) return;
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const now = Date.now();
      const day = istDate(now);
      setDay(day);
      timer = window.setTimeout(refresh, Date.parse(day + "T00:00:00+05:30") + 86400050 - now);
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [initial]);
  return today;
}
export default function CalendarDates({
  entries,
  initial,
  compact = false,
  personal = false,
  copy = studentDefaults,
}: {
  entries: CalendarCardEntry[];
  initial: string;
  compact?: boolean;
  personal?: boolean;
  copy?: typeof studentDefaults;
}) {
  const today = useCalendarDay(initial);
  const [query, setQuery] = useState("");
  const [range, setRange] = useState(0);
  const [exam, setExam] = useState("");
  useEffect(() => {
    if (!personal) return;
    const sync = () => setExam(readLocal("exam", ""));
    sync();
    window.addEventListener("arkado-exam", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("arkado-exam", sync);
      window.removeEventListener("storage", sync);
    };
  }, [personal]);
  const cards = compact
    ? upcomingHomepageDates(entries, today, exam, 6, 30)
    : scheduleDates(entries, today)
        .sort((a, b) => a.start.localeCompare(b.start))
        .filter(
          (e) =>
            (!range || daysTo(e.start, today) <= range) &&
            (e.name + " " + e.paper + " " + e.cycle)
              .toLowerCase()
              .includes(query.trim().toLowerCase())
        );
  if (compact && !cards.length) return null;
  const hasPlannedCards = cards.some((e) => e.status === "planned");
  return (
    <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      {compact ? (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{copy.upcoming}</h2>
            {hasPlannedCards && (
              <p className="mt-0.5 text-xs text-stone-600">
                Expected dates from Arkado schedule — verify with official board notice.
              </p>
            )}
          </div>
          <Link
            prefetch={false}
            className="py-2 text-sm font-bold text-orange-800 hover:underline"
            href="/exam-calendar"
          >
            {copy.exam_calendar} →
          </Link>
        </div>
      ) : (
        <div className="mb-5 flex flex-wrap gap-2">
          <input
            type="search"
            aria-label={copy.filter_exam}
            placeholder={copy.filter_exam}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-300 px-3"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="min-h-11 rounded-xl border border-stone-300 px-3"
            aria-label={copy.calendar_range}
            value={range}
            onChange={(e) => setRange(+e.target.value)}
          >
            <option value={0}>{copy.all}</option>
            <option value={7}>{copy.week}</option>
            <option value={30}>{copy.month_window}</option>
          </select>
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((e) => {
          const month = e.precision === "month";
          const isPlanned = e.status === "planned";
          const monthShort = (d: string) =>
            new Date(d).toLocaleDateString("en-GB", {
              month: "short",
              timeZone: "UTC",
            });
          const monthLabel = (d: string) =>
            new Date(d).toLocaleDateString("en-GB", {
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            });
          const sameMonth = e.start.slice(0, 7) === e.end.slice(0, 7);
          const sameYear = e.start.slice(0, 4) === e.end.slice(0, 4);
          const monthWindowText = sameMonth
            ? monthLabel(e.start)
            : sameYear
              ? `${monthShort(e.start)}–${monthLabel(e.end)}`
              : `${monthLabel(e.start)} – ${monthLabel(e.end)}`;
          const n = daysTo(e.start, today);
          const stamp = (d: string) =>
            new Date(d).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            });
          const countdownLabel = month
            ? isPlanned
              ? `Expected ${monthWindowText}`
              : "Exact date pending"
            : n < 0
              ? isPlanned
                ? `Expected · ${copy.ongoing}`
                : copy.ongoing
              : n === 0
                ? isPlanned
                  ? `Expected · ${copy.today}`
                  : copy.today
                : n === 1
                  ? isPlanned
                    ? `Expected · ${copy.tomorrow}`
                    : copy.tomorrow
                  : isPlanned
                    ? `Expected · ${n} ${copy.days_left}`
                    : `${n} ${copy.days_left}`;
          return (
            <li
              key={JSON.stringify([e.examId, e.paper, e.cycle])}
              className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm shadow-sm hover:border-orange-300"
            >
              <div className="flex items-start gap-4">
                <time
                  dateTime={month ? e.start.slice(0, 7) : e.start}
                  className="flex w-16 shrink-0 flex-col overflow-hidden rounded-xl bg-orange-50 text-center ring-1 ring-orange-100"
                >
                  <span className="bg-orange-800 py-1 text-xs font-bold uppercase tracking-wider text-white">
                    {stamp(e.start).split(" ")[1]}
                  </span>
                  <span className="py-2 text-2xl font-black text-orange-950">
                    {month ? e.start.slice(0, 4) : Number(e.start.slice(-2))}
                  </span>
                </time>
                <div className="min-w-0">
                  <h3 className="mb-1 text-lg font-bold leading-tight">{e.name}</h3>
                  <p className="mb-2 text-xs text-stone-600">
                    {month
                      ? monthWindowText
                      : stamp(e.start) + (e.start !== e.end ? " – " + stamp(e.end) : "")}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={
                        isPlanned
                          ? "inline-block rounded-full border border-amber-200 bg-amber-50/70 px-2 py-0.5 text-xs font-semibold text-amber-950"
                          : "inline-block rounded-full bg-orange-50 px-2 py-0.5 text-xs font-bold text-orange-900"
                      }
                    >
                      {countdownLabel}
                    </span>
                    {e.ready && e.kitId && e.deliveryReady === true && (
                      <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        ⚡ Instant kit
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {(!compact || (e.scheduleId && e.paper !== "Exam")) && (
                <p className="text-stone-600">
                  {e.paper}
                  {!e.scheduleId && " · " + e.cycle}
                </p>
              )}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                {e.source ? (
                  <a
                    href={e.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-3 underline underline-offset-4"
                  >
                    {copy.notice} ↗
                  </a>
                ) : (
                  <span className="text-xs text-stone-500">Check board notice</span>
                )}
                <Link
                  prefetch={false}
                  href={
                    e.ready && e.kitId
                      ? "/course/" + encodeURIComponent(e.kitId)
                      : "/search?q=" +
                        encodeURIComponent(
                          e.name
                            .replace(/^UPSC EPFO APFC$/, "EPFO APFC")
                            .replace(/^CSIR UGC NET$/, "CSIR NET")
                        )
                  }
                  className="rounded-xl bg-orange-800 px-3 py-3 text-sm font-bold text-white hover:bg-orange-900"
                >
                  {e.ready && e.kitId
                    ? "View kit"
                    : !month && n >= 0 && n <= 7
                      ? copy.revision
                      : copy.find_kits}{" "}
                  →
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
      {!cards.length && (
        <p role="status" className="py-8">
          {copy.no_dates}
        </p>
      )}
    </section>
  );
}
