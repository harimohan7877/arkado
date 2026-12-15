"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import type { Course, Category, Settings } from "@/lib/store-types";
import { matchesText, searchTerms } from "@/lib/discovery";
import { studentCopy } from "@/lib/student-ui";
import { getWhatsAppChannel } from "@/lib/public-social-links";
import { saveLocal, readLocal } from "@/lib/study-progress";

function list(value?: string) {
  return [
    ...new Set(
      value
        ?.split(",")
        .map((x) => x.trim())
        .filter(Boolean)
    ),
  ];
}
export function RecentKit({ id }: { id: string }) {
  useEffect(() => {
    const old = readLocal<string[]>("recent", []);
    saveLocal(
      "recent",
      [id, ...(Array.isArray(old) ? old : []).filter((x) => x !== id)].slice(0, 4)
    );
  }, [id]);
  return null;
}

export function StudentShelf({
  index,
  settings,
}: {
  index: [string, string][];
  settings: Settings | null;
}) {
  const [filter, setFilter] = useState("");
  type Shelf = {
    key: string;
    kits: Pick<Course, "id" | "slug" | "title">[];
    total: number;
    failed?: boolean;
  };
  const [response, setResponse] = useState<Shelf>();
  const copy = studentCopy(settings);
  const [exam, setExam] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    const load = () => {
      const ids = readLocal<string[]>("recent", []);
      setRecent(Array.isArray(ids) ? ids.filter((id) => typeof id === "string").slice(0, 4) : []);
      setExam(readLocal<string>("exam", ""));
    };
    load();
    window.addEventListener("pageshow", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("pageshow", load);
      window.removeEventListener("storage", load);
    };
  }, []);
  const terms = searchTerms(filter);
  const choices = terms.length
    ? index.filter(([id, name]) => id === exam || matchesText(name, terms))
    : index;
  const selected = index.find(([id]) => id === exam);
  const key = selected
    ? "exam=" + encodeURIComponent(selected[0])
    : recent.map((id) => "recent=" + encodeURIComponent(id)).join("&");
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    fetch("/api/search-suggest?view=shelf&" + key, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!Array.isArray(data.kits)) throw new Error();
        if (!controller.signal.aborted) setResponse({ ...data, key });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ key, kits: [], total: 0, failed: true });
      });
    return () => controller.abort();
  }, [key]);
  const ready = key && response?.key === key ? response : null;
  const kits = ready?.kits ?? [];
  if (!index.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="my-exam" className="font-bold">
          {copy.saved}
        </label>
        {index.length > 30 && (
          <input
            type="search"
            aria-label={copy.filter_exam}
            placeholder={copy.filter_exam}
            className="min-h-11 min-w-0 max-w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
            maxLength={80}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        )}
        <select
          id="my-exam"
          value={selected ? exam : ""}
          onChange={(e) => {
            setFilter("");
            setExam(e.target.value);
            saveLocal("exam", e.target.value);
          }}
          className="min-h-11 max-w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="">{choices.length ? copy.choose : copy.empty}</option>
          {choices.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {selected && (
          <Link
            href={
              "/free-mock-tests?q=" +
              encodeURIComponent(selected[1].replace(/\b20\d\d\b/g, "").trim())
            }
            className="text-sm font-bold text-amber-900 underline"
          >
            {copy.mock_label} →
          </Link>
        )}
        {(selected || recent.length > 0) && (
          <button
            className="min-h-11 text-sm underline"
            onClick={() => {
              setFilter("");
              setRecent([]);
              setExam("");
              saveLocal("exam", null);
              saveLocal("recent", null);
            }}
          >
            {copy.clear}
          </button>
        )}
      </div>
      {key && !ready && <p role="status">{copy.loading}</p>}
      {ready?.failed && <p role="alert">{copy.search_error}</p>}
      {!!kits.length && (
        <>
          <h2 className="my-3 text-lg font-bold">{copy.recent}</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {kits.slice(0, 6).map((k) => (
              <Link
                key={k.id}
                prefetch={false}
                className="rounded-xl border border-stone-200 p-3 text-sm hover:border-amber-700"
                href={"/course/" + (k.slug || k.id)}
              >
                {k.title}
              </Link>
            ))}
          </div>
          {ready && ready.total > 6 && (
            <Link
              href={"/course/" + (kits[0].slug || kits[0].id) + "#choose-kits"}
              className="inline-block py-3 font-semibold text-amber-900"
            >
              {copy.builder} ({ready.total}) →
            </Link>
          )}
        </>
      )}
    </section>
  );
}

export function HomeExtras({
  courses,
  categories,
  settings,
}: {
  courses: Course[];
  categories: Category[];
  settings: Settings | null;
}) {
  const copy = studentCopy(settings);
  const config = settings?.homepage?.discovery_hero;
  const upcoming = list(config?.upcoming_ids)
    .map((id) => courses.find((k) => k.id === id || k.slug === id))
    .filter((k): k is Course => !!k)
    .slice(0, 8);
  const states = categories.filter((c) => list(config?.state_ids).includes(c.id));
  const reviews = (config?.testimonials || "")
    .split("\n")
    .map((line) => line.split("|"))
    .filter(([name, text]) => name?.trim() && text?.trim())
    .slice(0, 6);
  const channel = getWhatsAppChannel(settings?.social?.whatsapp_channel_url);
  const cls =
    "rounded-xl border border-stone-200 bg-white p-4 text-sm font-semibold hover:border-amber-700";
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <h2 className="text-xl font-bold">{copy.how}</h2>
      <ol className="grid gap-3 sm:grid-cols-3">
        {copy.steps.split("|").map((step, i) => (
          <li
            key={i}
            className="flex items-center gap-3 rounded-xl bg-hero-paper p-4 text-sm font-semibold"
          >
            <span className="text-xl font-black text-amber-800">0{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      {!!upcoming.length && (
        <>
          <h2 className="text-xl font-bold">{copy.upcoming}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {upcoming.map((k) => (
              <Link
                key={k.id}
                href={"/course/" + (k.slug || k.id)}
                prefetch={false}
                className={cls}
              >
                {k.title}
              </Link>
            ))}
          </div>
        </>
      )}
      {!!states.length && (
        <>
          <h2 className="text-xl font-bold">{copy.states}</h2>
          <div className="flex flex-wrap gap-3">
            {states.map((c) => (
              <Link key={c.id} href={"/category/" + c.id} prefetch={false} className={cls}>
                {c.name}
              </Link>
            ))}
          </div>
        </>
      )}
      {!!reviews.length && (
        <>
          <h2 className="text-xl font-bold">{copy.reviews}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {reviews.map(([name, text], i) => (
              <blockquote className={cls} key={i}>
                {text}
                <footer className="mt-2 text-stone-600">— {name}</footer>
              </blockquote>
            ))}
          </div>
        </>
      )}
      {channel && (
        <a
          href={channel}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center rounded-xl bg-emerald-800 px-4 text-sm font-bold text-white"
        >
          {copy.community} ↗
        </a>
      )}
    </div>
  );
}
