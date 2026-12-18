import { it, expect, describe } from "vitest";
import {
  validateCalendar,
  validSource,
  publicDates,
  istDate,
  rankCalendar,
} from "@/lib/exam-calendar";
import { reviewedCalendar } from "@/lib/calendar-data";
import { buildNewArrivalCourses } from "@/lib/home-data";
const row = { ...reviewedCalendar[0], ready: true };
const kit = { is_active: true, price: 99, title: row.name, id: row.kitId, exam_id: row.examId };
const date = "2026-12-17";
describe("Exam calendar", () => {
  it("rotates at midnight IST and keeps the final day", () => {
    expect(istDate(Date.parse("2026-12-20T18:29:59Z"))).toBe("2026-12-20");
    expect(istDate(Date.parse("2026-12-20T18:30:00Z"))).toBe("2026-12-21");
    expect(rankCalendar([row], [kit], row.end)).toHaveLength(1);
    expect(rankCalendar([row], [kit], "2026-12-21")).toHaveLength(0);
    expect(kit.is_active).toBe(true);
  });
  it("does not promote missing, disabled or mismatched kits", () => {
    for (const bad of [{ price: 0 }, { exam_id: "other" }, { is_active: false }, { id: "other" }])
      expect(rankCalendar([row], [{ ...kit, ...bad }], date)).toHaveLength(0);
    expect(rankCalendar([{ ...row, ready: false }], [kit], date)).toHaveLength(0);
  });
  it("keeps tentative dates and exclusions out, handles split windows", () => {
    expect(publicDates(reviewedCalendar, date).every((e) => e.status === "confirmed")).toBe(true);
    expect(
      publicDates(reviewedCalendar, "2026-12-19")
        .filter((e) => e.examId === "6002")
        .map((e) => e.start)
    ).toEqual(["2026-12-21"]);
    for (const status of ["cancelled", "postponed", "tentative"] as const)
      expect(publicDates([{ ...row, status }], date)).toHaveLength(0);
    expect(publicDates([{ ...row, exclude: true }], date)).toHaveLength(0);
  });
  it("validates notices, dates, duplicate records and strips unknown fields", () => {
    expect(validSource("https://ibps.in.example.com/a")).toBe(false);
    for (const value of [
      { start: "2026-02-30" },
      { end: "2026-12-11" },
      { source: "" },
      { pinUntil: "2026-12-22" },
      { kitId: "" },
    ])
      expect(() => validateCalendar([{ ...row, ...value }])).toThrow();
    expect(() => validateCalendar([row, row])).toThrow();
    expect(validateCalendar([{ ...row, privateData: "x" }])[0]).not.toHaveProperty("privateData");
  });
  it("limits to six different exams and gives pinned then personal items priority", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({
      ...row,
      examId: String(i),
      kitId: String(i),
      pinUntil: i === 9 ? row.start : "",
    }));
    const kits = rows.map((e) => ({ ...kit, id: e.kitId, exam_id: e.examId }));
    expect(rankCalendar([...rows, rows[0]], kits, date, "8").map((r) => r.entry.examId)).toEqual([
      "9",
      "8",
      "0",
      "1",
      "2",
      "3",
    ]);
  });
  it("does not call a price edit a new launch", () => {
    const old = { ...kit, created_at: "2021-01-01", updated_at: new Date().toISOString() };
    expect(buildNewArrivalCourses([old], {})).toEqual([]);
    expect(
      buildNewArrivalCourses([{ ...kit, created_at: new Date().toISOString() }], {})
    ).toHaveLength(1);
  });
});
