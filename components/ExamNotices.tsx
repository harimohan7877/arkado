"use client";
import { useSyncExternalStore } from "react";
import { istDate } from "@/lib/exam-calendar";
import type { examNotices } from "@/lib/exam-notices";
import { studentDefaults } from "@/lib/student-ui";

// The exam page can be cached for a week. Resolve the day on the device
// so an old page cannot announce a finished exam as upcoming.
function subscribe(refresh: () => void) {
  let timer: number;
  function schedule() {
    clearTimeout(timer);
    const now = Date.now();
    const midnight = Date.parse(istDate(now) + "T00:00:00+05:30") + 86400000;
    timer = window.setTimeout(schedule, midnight - now + 50);
    refresh();
  }
  schedule();
  window.addEventListener("pageshow", schedule);
  document.addEventListener("visibilitychange", schedule);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("pageshow", schedule);
    document.removeEventListener("visibilitychange", schedule);
  };
}

function label(date: string) {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export default function ExamNotices({ entries }: { entries: ReturnType<typeof examNotices> }) {
  const today = useSyncExternalStore(subscribe, istDate, () => "");
  const dates = entries.filter((e) => e.checked <= today && e.end >= today);
  if (!dates.length) return null;
  return (
    <section className="mt-3 text-sm text-stone-200" aria-label={studentDefaults.exam_calendar}>
      <ul className="divide-y divide-white/20">
        {dates.map((e) => (
          <li
            key={JSON.stringify([e.cycle, e.paper])}
            className="flex flex-wrap items-center gap-x-3"
          >
            <span className="font-bold text-amber-200">
              <time dateTime={e.start}>{label(e.start)}</time>
              {e.end !== e.start && (
                <>
                  {" "}
                  – <time dateTime={e.end}>{label(e.end)}</time>
                </>
              )}
            </span>
            <span>
              {e.paper} · {e.cycle}
            </span>
            <a
              href={e.source}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center underline underline-offset-4 active:opacity-80"
            >
              {studentDefaults.notice} ↗
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs">{studentDefaults.calendar_note}</p>
    </section>
  );
}
