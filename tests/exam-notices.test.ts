import { it, expect } from "vitest";
import { reviewedCalendar } from "@/lib/calendar-data";
import { istDate } from "@/lib/exam-calendar";
import { examNotices } from "@/lib/exam-notices";

const row = {
  ...reviewedCalendar[0],
  examId: "sample",
  start: "2027-01-01",
  end: "2027-01-02",
  status: "confirmed" as const,
  checked: "2026-12-30",
  source: "https://upsc.gov.in/test.pdf",
  exclude: false,
  precision: "date" as const,
};
it("expires at midnight IST after the final day and keeps distinct papers in date order", () => {
  const next = { ...row, paper: "Mains", start: "2027-02-01", end: "2027-02-02" };
  const entries = [next, row];
  const before = istDate(Date.parse("2027-01-02T18:29:59Z"));
  const after = istDate(Date.parse("2027-01-02T18:30:00Z"));
  expect(examNotices(entries, "sample", before).map((e) => e.paper)).toEqual([
    row.paper,
    next.paper,
  ]);
  expect(examNotices(entries, "sample", after).map((e) => e.paper)).toEqual([next.paper]);
});
it("never promotes tentative dates, a different exam, month estimates, or unknown notices", () => {
  expect(
    examNotices(
      [
        { ...row, status: "planned" },
        { ...row, status: "tentative" },
        { ...row, status: "cancelled" },
        { ...row, status: "postponed" },
        { ...row, precision: "month" },
        { ...row, exclude: true },
        { ...row, examId: "other" },
        { ...row, source: "https://upsc.gov.in.example.org/test.pdf" },
        { ...row, checked: "2027-01-03" },
      ],
      "sample",
      "2027-01-01"
    )
  ).toEqual([]);
});
