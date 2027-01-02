// Calendar records are reviewed, versioned public data. No remote calls or product writes.
export type Entry = {
  name: string;
  examId: string;
  paper: string;
  cycle: string;
  start: string;
  end: string;
  source: string;
  checked: string;
  precision?: "month" | "date";
  scheduleId?: number;
  status: "planned" | "confirmed" | "tentative" | "postponed" | "cancelled";
  kitId: string;
  ready: boolean;
  pinUntil?: string;
  exclude?: boolean;
};
export type CalendarCardEntry = Entry & { deliveryReady?: boolean };
export type CatalogItem = {
  id: string;
  exam_id: string;
  title: string;
  is_active: boolean;
  price: number;
};
const day = 86400000;
export function istDate(now = Date.now()) {
  return new Date(now + 19800000).toISOString().slice(0, 10);
}
export function validDate(s: string) {
  return (
    typeof s === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function daysTo(date: string, today: string) {
  return (Date.parse(date) - Date.parse(today)) / day;
}
export function validSource(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      u.pathname.length > 1 &&
      /(^|\.)(nta\.ac\.in|gov\.in|nic\.in|ibps\.in|sidbi\.in|newindia\.co\.in)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}
export function validateCalendar(raw: unknown): Entry[] {
  if (!Array.isArray(raw) || raw.length > 2000) throw Error("Expected up to 2,000 calendar rows");
  const seen = new Set<string>();
  return raw.map((r, i) => {
    const fail = (reason: string): never => {
      throw Error("Row " + (i + 1) + " — " + reason);
    };
    if (!r || typeof r !== "object") return fail("invalid record");
    const {
      name,
      examId,
      paper,
      cycle,
      start,
      end,
      source,
      checked,
      status,
      precision,
      scheduleId,
      kitId,
      ready,
      pinUntil,
      exclude,
    } = r;
    if (
      ![name, examId, paper, cycle].every(
        (s) => typeof s === "string" && s.trim() === s && s.length && s.length <= 120
      ) ||
      typeof kitId !== "string" ||
      !/^[-\w]{0,180}$/.test(kitId) ||
      !/^[-\w]+$/.test(examId)
    )
      return fail("check exam, paper, cycle and kit IDs");
    if (
      !["planned", "confirmed", "tentative", "postponed", "cancelled"].includes(status) ||
      typeof ready !== "boolean" ||
      (ready && !kitId) ||
      (exclude !== undefined && typeof exclude !== "boolean")
    )
      return fail("check status and readiness");
    if (
      !validDate(checked) ||
      typeof source !== "string" ||
      source.length > 500 ||
      (source !== ""
        ? !validSource(source)
        : status === "confirmed" || !Number.isSafeInteger(scheduleId)) ||
      (scheduleId !== undefined && (!Number.isSafeInteger(scheduleId) || scheduleId < 1)) ||
      (precision !== undefined && !["month", "date"].includes(precision)) ||
      (precision === "month" &&
        (typeof start !== "string" ||
          typeof end !== "string" ||
          !start.endsWith("-01") ||
          end !== monthEnd(end.slice(0, 7))))
    )
      return fail("verified notice URL and review date required");
    if (
      !(validDate(start) && validDate(end) && end >= start && daysTo(end, start) <= 123) &&
      !(status !== "confirmed" && status !== "planned" && start === "" && end === "")
    )
      return fail("check start/end dates");
    if (pinUntil !== undefined && typeof pinUntil !== "string") return fail("invalid pin");
    if (pinUntil && (!validDate(pinUntil) || pinUntil > end))
      return fail("pin must expire by the last exam day");
    const key = JSON.stringify([examId, cycle, paper.toLowerCase()]);
    if (seen.has(key)) return fail("duplicate exam, cycle and paper");
    seen.add(key);
    return {
      name,
      examId,
      paper,
      cycle,
      start,
      end,
      source,
      checked,
      status,
      precision,
      scheduleId,
      kitId,
      ready,
      pinUntil,
      exclude,
    };
  });
}
export function monthEnd(month: string) {
  if (!validDate(month + "-01")) return "";
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

// A supplied schedule can inform preparation without claiming a verified notice.
export function scheduleDates<T extends Entry>(entries: T[], today: string): T[] {
  if (!validDate(today)) return [];
  return entries
    .filter(
      (e) =>
        (e.status === "confirmed" || e.status === "planned") &&
        !e.exclude &&
        e.checked <= today &&
        e.end >= today
    )
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
}

// Stable throughout an IST day, with no random hydration or per-user requests.
export function dailyOrder(entries: Entry[], today: string, preferred = "") {
  const exact = entries
    .filter((e) => e.precision !== "month")
    .sort(
      (a, b) => Number(a.start < today) - Number(b.start < today) || a.start.localeCompare(b.start)
    );
  const months = entries.filter((e) => e.precision === "month");
  const rotated: Entry[] = [];
  for (const active of [true, false]) {
    const pool = months.filter((e) => e.start <= today === active);
    if (!pool.length) continue;
    const offset = Math.floor(Date.parse(today) / day) % pool.length;
    rotated.push(...pool.slice(offset), ...pool.slice(0, offset));
  }
  const urgent = exact.filter((e) => daysTo(e.start, today) <= 7);
  const later = exact.filter((e) => daysTo(e.start, today) > 7);
  const top = [...urgent.splice(0, rotated.length ? 5 : 6)];
  top.push(...later.splice(0, Math.max(0, 4 - top.length)));
  return [...top, ...rotated.slice(0, 2), ...urgent, ...later, ...rotated.slice(2)].sort(
    (a, b) =>
      Number(!!b.pinUntil && b.pinUntil >= today) - Number(!!a.pinUntil && a.pinUntil >= today) ||
      Number(b.examId === preferred) - Number(a.examId === preferred)
  );
}

export function publicDates(entries: Entry[], today: string) {
  if (!validDate(today)) return [];
  return entries
    .filter((e) => e.status === "confirmed" && !e.exclude && e.checked <= today && e.end >= today)
    .sort(
      (a, b) =>
        Number(a.start < today) - Number(b.start < today) ||
        a.start.localeCompare(b.start) ||
        a.name.localeCompare(b.name)
    );
}

/** Priority score for focus and major national/state exams on homepage calendar cards. */
export function calendarFocusScore(entry: Pick<Entry, "name" | "kitId" | "examId">): number {
  const hay = `${entry.name} ${entry.kitId}`.toLowerCase();
  if (/\b(ibps|sbi|rbi|nabard|bank)\b|lic aao/.test(hay)) return 30;
  if (/rrb|railway|ntpc/.test(hay)) return 40;
  if (/rajasthan|rpsc|rssb|rsmssb|reet|riico/.test(hay)) return 35;
  if (/\bssc\b|^ssc-|\bssc-/.test(hay)) return 35;
  if (/\b(bpsc|uppsc|upsssc|mppsc|hssc|afcat|upsc)\b/.test(hay)) return 10;
  return 0;
}

/**
 * Picks up to `limit` distinct upcoming exams for the homepage calendar strip.
 * Keeps `confirmed` rows ahead of `planned` rows without ever mislabelling a
 * `planned` entry as confirmed. Falls back to `planned` schedule entries when
 * fewer than `limit` confirmed notices are active.
 */
export function upcomingHomepageDates<T extends CalendarCardEntry>(
  entries: T[],
  today: string,
  preferred = "",
  limit = 6,
  windowDays = 30
): T[] {
  if (!validDate(today) || limit <= 0) return [];
  const active = entries.filter(
    (e) =>
      (e.status === "confirmed" || e.status === "planned") &&
      !e.exclude &&
      e.checked <= today &&
      e.end >= today &&
      daysTo(e.start, today) <= windowDays
  );
  if (!active.length) return [];

  const sorted = [...active].sort((a, b) => {
    const pinDiff =
      Number(Boolean(b.pinUntil && b.pinUntil >= today)) -
      Number(Boolean(a.pinUntil && a.pinUntil >= today));
    if (pinDiff) return pinDiff;

    const prefDiff = Number(b.examId === preferred) - Number(a.examId === preferred);
    if (prefDiff) return prefDiff;

    const confirmedDiff =
      Number(b.status === "confirmed") - Number(a.status === "confirmed");
    if (confirmedDiff) return confirmedDiff;

    const focusDiff = calendarFocusScore(b) - calendarFocusScore(a);
    if (focusDiff) return focusDiff;

    const readyDiff =
      Number(Boolean(b.ready && b.kitId && b.deliveryReady === true)) -
      Number(Boolean(a.ready && a.kitId && a.deliveryReady === true));
    if (readyDiff) return readyDiff;

    const aDays = Math.max(0, daysTo(a.start, today));
    const bDays = Math.max(0, daysTo(b.start, today));
    if (aDays !== bDays) return aDays - bDays;

    const exactDiff =
      Number(b.precision !== "month") - Number(a.precision !== "month");
    if (exactDiff) return exactDiff;

    return a.name.localeCompare(b.name);
  });

  const seen = new Set<string>();
  const picked: T[] = [];
  for (const row of sorted) {
    if (seen.has(row.examId)) continue;
    seen.add(row.examId);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}
export function rankCalendar<T extends CatalogItem>(
  entries: Entry[],
  courses: T[],
  today: string,
  preferred = ""
) {
  const candidates = scheduleDates(entries, today).filter(
    (e) => e.ready && daysTo(e.start, today) <= 30
  );
  if (!candidates.length) return [];
  const byId = new Map(courses.map((c) => [String(c.id), c]));
  const used = new Set<string>();
  return dailyOrder(candidates, today, preferred)
    .flatMap((e) => {
      const kit = byId.get(e.kitId);
      if (
        !kit ||
        kit.is_active !== true ||
        String(kit.exam_id) !== e.examId ||
        !Number.isFinite(kit.price) ||
        kit.price <= 0 ||
        used.has(e.examId)
      )
        return [];
      used.add(e.examId);
      return [{ entry: e, kit }];
    })
    .slice(0, 6);
}

// Preserve the first (highest priority) kit per exam, including numeric IDs.
export function distinctExams<T extends { id: string; exam_id?: unknown }>(
  items: T[],
  limit: number
) {
  const result: T[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const key = String(item.exam_id ?? "").trim() || "kit:" + item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}
