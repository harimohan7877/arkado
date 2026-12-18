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
  status: "confirmed" | "tentative" | "postponed" | "cancelled";
  kitId: string;
  ready: boolean;
  pinUntil?: string;
  exclude?: boolean;
};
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
      !["confirmed", "tentative", "postponed", "cancelled"].includes(status) ||
      typeof ready !== "boolean" ||
      (ready && !kitId) ||
      (exclude !== undefined && typeof exclude !== "boolean")
    )
      return fail("check status and readiness");
    if (
      !validDate(checked) ||
      typeof source !== "string" ||
      source.length > 500 ||
      !validSource(source)
    )
      return fail("verified notice URL and review date required");
    if (
      !(validDate(start) && validDate(end) && end >= start && daysTo(end, start) <= 120) &&
      !(status !== "confirmed" && start === "" && end === "")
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
      kitId,
      ready,
      pinUntil,
      exclude,
    };
  });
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
export function rankCalendar<T extends CatalogItem>(
  entries: Entry[],
  courses: T[],
  today: string,
  preferred = ""
) {
  const candidates = publicDates(entries, today).filter(
    (e) => e.ready && daysTo(e.start, today) <= 30
  );
  if (!candidates.length) return [];
  const byId = new Map(courses.map((c) => [String(c.id), c]));
  const used = new Set<string>();
  return candidates
    .sort(
      (a, b) =>
        Number(!!b.pinUntil && b.pinUntil >= today) - Number(!!a.pinUntil && a.pinUntil >= today) ||
        Number(b.examId === preferred) - Number(a.examId === preferred)
    )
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
export function distinctExams<T extends { id: string; exam_id?: unknown }>(items: T[], limit: number) {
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
