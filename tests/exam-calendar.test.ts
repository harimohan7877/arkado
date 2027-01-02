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

import {
  dailyOrder,
  monthEnd,
  scheduleDates,
  calendarFocusScore,
  upcomingHomepageDates,
} from "@/lib/exam-calendar";
describe("Preparation schedule", () => {
  const pool = Array.from({ length: 8 }, (_, i) => ({
    ...row,
    name: "Exam " + i,
    examId: String(i),
    kitId: "pack-" + i,
    start: "2027-03-01",
    end: "2027-03-31",
    precision: "month" as const,
    status: "planned" as const,
    source: "",
    scheduleId: i + 1,
  }));
  const kits = pool.map((e) => ({ ...kit, id: e.kitId, exam_id: e.examId }));
  it("rotates without reshuffling on refresh and retires after the month", () => {
    const run = (date: string) => rankCalendar(pool, kits, date).map((r) => r.entry.examId);
    expect(run("2027-03-11")).toEqual(run("2027-03-11"));
    expect(run("2027-03-11")).not.toEqual(run("2027-03-12"));
    expect(new Set([...run("2027-03-11"), ...run("2027-03-13")]).size).toBe(8);
    expect(run("2027-03-31")).toHaveLength(6);
    expect(run("2027-04-01")).toHaveLength(0);
    expect(run("2027-01-01")).toHaveLength(0);
  });
  it("supports moving a month to an exact day and blocking a postponement", () => {
    const updated = {
      ...pool[0],
      precision: "date" as const,
      start: "2027-03-13",
      end: "2027-03-13",
    };
    expect(dailyOrder([...pool.slice(1), updated], "2027-03-10")[0]).toBe(updated);
    expect(scheduleDates([updated], "2027-03-14")).toHaveLength(0);
    expect(scheduleDates([{ ...updated, status: "postponed" }], "2027-03-12")).toHaveLength(0);
    expect(monthEnd("2028-02")).toBe("2028-02-29");
    expect(() => validateCalendar([{ ...pool[0], start: "2027-03-15" }])).toThrow();
    expect(() => validateCalendar([{ ...pool[0], status: "confirmed" }])).toThrow();
  });
  it("never substitutes the WBCS date from the BPSC note", () => {
    expect(reviewedCalendar.some((e) => e.scheduleId === 607)).toBe(false);
    expect(scheduleDates(reviewedCalendar, "2027-01-16").some((e) => e.examId === "1002")).toBe(
      true
    );
  });
  it("falls back to planned upcoming exams with focus priority without mislabelling them confirmed", () => {
    const today = "2027-01-02";
    expect(publicDates(reviewedCalendar, today)).toHaveLength(0);
    const picked = upcomingHomepageDates(reviewedCalendar, today, "", 6, 30);
    expect(picked).toHaveLength(6);
    expect(picked.every((e) => e.status === "planned")).toBe(true);
    expect(picked.map((e) => e.name).slice(0, 4)).toEqual([
      "RRB NTPC Undergraduate",
      "SSC GD Constable",
      "Rajasthan CET Graduation",
      "IBPS RRB Office Assistant",
    ]);
    expect(
      calendarFocusScore({
        name: "CG Vyapam Patwari Recruitment Examination",
        examId: "8133",
        kitId: "cg-vyapam-patwari-omr-written-exam-5-full-mock-tests",
      })
    ).toBe(0);
  });
  it("keeps confirmed notices ahead of planned rows and prioritizes delivery-ready ties", () => {
    const confirmedRow = { ...row, start: "2027-01-25", end: "2027-01-25", checked: "2027-01-01" };
    const plannedReady = {
      ...pool[0],
      name: "UPSSSC Exam B",
      examId: "902",
      start: "2027-01-15",
      end: "2027-01-15",
      precision: "date" as const,
      checked: "2027-01-01",
      deliveryReady: true,
    };
    const plannedNotReady = {
      ...pool[1],
      name: "UPSSSC Exam A",
      examId: "901",
      start: "2027-01-10",
      end: "2027-01-10",
      precision: "date" as const,
      checked: "2027-01-01",
      deliveryReady: false,
    };
    const out = upcomingHomepageDates(
      [plannedNotReady, plannedReady, confirmedRow],
      "2027-01-02",
      "",
      3,
      30
    );
    expect(out.map((e) => e.examId)).toEqual([confirmedRow.examId, "902", "901"]);
  });
});
