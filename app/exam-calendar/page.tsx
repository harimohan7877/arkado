import type { Metadata } from "next";
import Link from "next/link";
import CalendarDates from "@/components/CalendarDates";
import { reviewedCalendar } from "@/lib/calendar-data";
import { istDate } from "@/lib/exam-calendar";
import { studentDefaults as copy } from "@/lib/student-ui";
export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "Upcoming Exam Calendar | Arkado",
  description: "Explore exam dates, planning windows and available official notices across India.",
  alternates: { canonical: "/exam-calendar" },
  robots: { index: false, follow: true },
};
export default function CalendarPage() {
  return (
    <main className="mx-auto max-w-7xl py-8">
      <header className="px-4 sm:px-6 lg:px-8">
        <Link href="/" prefetch={false} className="text-sm font-semibold text-orange-800">
          ← {copy.home}
        </Link>
        <h1 className="mt-6 text-3xl font-bold">{copy.exam_calendar}</h1>
        <p className="mt-2 text-stone-600">
          {copy.calendar_note} Planning dates are from the Arkado schedule. Confirm them with the
          exam board before making travel plans.
        </p>
      </header>
      <CalendarDates
        entries={reviewedCalendar.filter(
          (e) => (e.status === "confirmed" || e.status === "planned") && !e.exclude
        )}
        initial={istDate()}
      />
    </main>
  );
}
