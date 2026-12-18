"use client";
import { useState } from "react";
import { reviewedCalendar } from "@/lib/calendar-data";
import {
  daysTo,
  istDate,
  monthEnd,
  rankCalendar,
  validateCalendar,
  type Entry,
} from "@/lib/exam-calendar";
type Product = { id: string; title: string; examId?: string; price?: number; type: string };
export default function CalendarPlanner({ items }: { items: Product[] }) {
  const [date, setDate] = useState(() => istDate());
  const [rows, setRows] = useState<Entry[]>(reviewedCalendar);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(0);
  const [filter, setFilter] = useState("");
  const products = items
    .filter((i) => i.type === "product")
    .map((i) => ({ ...i, is_active: true, exam_id: i.examId ?? "", price: Number(i.price) }));
  const current = rows[selected];
  const addExam = () => {
    const start = date || istDate();
    setRows([
      ...rows,
      {
        name: "",
        examId: "",
        paper: "Exam",
        cycle: start.slice(0, 4),
        start,
        end: start,
        checked: istDate(),
        source: "",
        status: "tentative",
        kitId: "",
        ready: false,
      },
    ]);
    setFilter("");
    setSelected(rows.length);
  };
  const patch = (changes: Partial<Entry>) =>
    setRows(rows.map((e, i) => (i === selected ? { ...e, ...changes } : e)));
  let problem = "";
  try {
    validateCalendar(rows);
  } catch (e) {
    problem = (e as Error).message;
  }
  const ranked = problem ? [] : rankCalendar(rows, products, date);
  const matches = current ? products.filter((c) => c.exam_id === current.examId) : [];
  const alerts = rows.filter(
    (e) => !e.exclude && (!e.end || e.end >= date) && (!e.start || daysTo(e.start, date) <= 30)
  );
  const field = "min-h-11 max-w-full w-full rounded-lg border border-stone-300 bg-white px-2";
  return (
    <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
      <h3 className="font-bold">Exam calendar · Local preview</h3>
      <p>
        Changes stay in this tab. Export the reviewed JSON before leaving. Publishing requires a
        separate code review.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="rounded-lg border px-3 py-3" onClick={addExam}>
          Add exam or stage
        </button>
        <label>
          Preview date (IST)
          <input
            type="date"
            className={field}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          Import reviewed JSON
          <input
            className="block max-w-full"
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 1500000) throw Error("File too large");
                const imported = validateCalendar(JSON.parse(await file.text()));
                if (!imported.length) throw Error("No records");
                setRows(imported);
                setSelected(0);
                setFilter("");
                setError("");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          />
        </label>
        <button
          type="button"
          disabled={!!problem}
          className="rounded-lg bg-stone-900 px-3 py-3 text-white disabled:opacity-50"
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([JSON.stringify(validateCalendar(rows), null, 2)], {
                type: "application/json",
              })
            );
            a.download = "exam-calendar.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          Export JSON
        </button>
      </div>
      {(problem || error) && (
        <p role="alert" className="text-red-800">
          {problem || error}
        </p>
      )}
      <p>
        {alerts.length} upcoming or unresolved · {ranked.length} eligible for promotion
      </p>
      <ul>
        {ranked.map(({ entry, kit }) => (
          <li key={entry.examId}>
            {entry.precision === "month" ? entry.start.slice(0, 7) : entry.start} · {kit.title} ·{" "}
            {entry.pinUntil && entry.pinUntil >= date ? "Pinned" : "Ready"}
          </li>
        ))}
      </ul>
      <input
        type="search"
        aria-label="Filter schedule"
        className={field}
        placeholder="Filter by exam or paper"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="max-h-52 overflow-y-auto">
        {rows.map(
          (r, i) =>
            (r.name + " " + r.paper).toLowerCase().includes(filter.toLowerCase()) && (
              <button
                className="block min-h-11 w-full px-2 text-left aria-pressed:bg-orange-50"
                type="button"
                key={i}
                aria-pressed={selected === i}
                onClick={() => setSelected(i)}
              >
                {r.name} · {r.paper} ·{" "}
                {r.precision === "month" ? r.start.slice(0, 7) : r.start || "Date pending"} ·{" "}
                {r.status} ·{" "}
                {r.exclude
                  ? "Excluded"
                  : r.end && r.end < date
                    ? "Ended"
                    : !r.ready
                      ? "Check delivery"
                      : !products.some((c) => c.id === r.kitId && c.exam_id === r.examId)
                        ? "Missing kit"
                        : "Mapped"}
              </button>
            )
        )}
      </div>
      {current && (
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 font-bold">
            {current.name} · {current.paper} · {current.cycle}
          </legend>
          {(["name", "paper", "cycle"] as const).map((k) => (
            <label key={k}>
              {k}
              <input
                className={field}
                value={current[k]}
                onChange={(e) => patch({ [k]: e.target.value, ready: false })}
              />
            </label>
          ))}
          <label>
            Schedule type
            <select
              className={field}
              value={current.precision ?? "date"}
              onChange={(e) => {
                const month = (current.start || date || istDate()).slice(0, 7);
                patch(
                  e.target.value === "month"
                    ? {
                        precision: "month",
                        start: month + "-01",
                        end: monthEnd(month),
                        pinUntil: "",
                        ready: false,
                      }
                    : { precision: "date", start: "", end: "", pinUntil: "", ready: false }
                );
              }}
            >
              <option value="date">Exact date or range</option>
              <option value="month">Month or month range</option>
            </select>
          </label>
          {current.precision === "month" &&
            (["start", "end"] as const).map((k) => (
              <label key={k}>
                {k} month
                <input
                  type="month"
                  className={field}
                  value={current[k].slice(0, 7)}
                  onChange={(e) => {
                    const m = e.target.value;
                    if (!m) return;
                    if (k === "end") patch({ end: monthEnd(m), ready: false, pinUntil: "" });
                    else
                      patch({
                        start: m + "-01",
                        end:
                          current.start.slice(0, 7) === current.end.slice(0, 7) ||
                          current.end.slice(0, 7) < m
                            ? monthEnd(m)
                            : current.end,
                        ready: false,
                        pinUntil: "",
                      });
                  }}
                />
              </label>
            ))}
          {(["start", "end", "checked", "pinUntil"] as const)
            .filter((k) => current.precision !== "month" || (k !== "start" && k !== "end"))
            .map((k) => (
              <label key={k}>
                {k}
                <input
                  type="date"
                  className={field}
                  value={current[k] || ""}
                  onChange={(e) =>
                    patch({
                      [k]: e.target.value,
                      ...(k === "start" && (!current.end || current.end === current.start)
                        ? { end: e.target.value }
                        : {}),
                      ready: k === "pinUntil" ? current.ready : false,
                    })
                  }
                />
              </label>
            ))}
          <label>
            Official notice
            <input
              type="url"
              className={field}
              value={current.source}
              onChange={(e) => patch({ source: e.target.value, ready: false })}
            />
          </label>
          <label>
            Status
            <select
              className={field}
              value={current.status}
              onChange={(e) =>
                patch({ status: e.target.value as Entry["status"], ready: false, pinUntil: "" })
              }
            >
              {["planned", "confirmed", "tentative", "postponed", "cancelled"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Exam ID
            <input
              className={field}
              value={current.examId}
              onChange={(e) => patch({ examId: e.target.value, kitId: "", ready: false })}
            />
          </label>
          <label>
            Active kits ({matches.length})
            <select
              className={field}
              value={current.kitId}
              onChange={(e) => patch({ kitId: e.target.value, ready: false })}
            >
              <option value="">Select kit</option>
              {matches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={current.ready}
              disabled={
                !["confirmed", "planned"].includes(current.status) ||
                !matches.some((c) => c.id === current.kitId)
              }
              onChange={(e) => patch({ ready: e.target.checked })}
            />{" "}
            Allow this kit in Featured after review
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!current.exclude}
              onChange={(e) => patch({ exclude: e.target.checked })}
            />{" "}
            Exclude from calendar
          </label>
        </fieldset>
      )}
    </section>
  );
}
