import { publicDates, validSource, type Entry } from "./exam-calendar";

// Only reviewed rows for this exact exam. The general planning calendar may
// contain unconfirmed estimates or whole months that are not exam notices.
export function examNotices(rows: Entry[], examId: string, today: string) {
  return publicDates(rows, today)
    .filter((row) => row.examId === examId && row.precision !== "month" && validSource(row.source))
    .sort((a, b) => a.start.localeCompare(b.start))
    .map(({ paper, cycle, start, end, source, checked }) => ({
      paper,
      cycle,
      start,
      end,
      source,
      checked,
    }));
}
