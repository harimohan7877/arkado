"use client";
import Link from "next/link";
import { SavedKits } from "./SavedKits";
import PracticeList from "./PracticeList";
import { Glyph } from "./PracticeBadge";
import { pinLimit, pinnedExams, type Practice } from "@/lib/practice-dashboard";
import { useState, useEffect, useRef } from "react";
import type { StudyKit, Category, Settings } from "@/lib/store-types";
import { matchesText, searchTerms } from "@/lib/discovery";
import { studentCopy } from "@/lib/student-ui";
import { getWhatsAppCommunity, getWhatsAppChannel } from "@/lib/public-social-links";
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
  practice,
  index,
  settings,
}: {
  practice: Practice[];
  index: [string, string][];
  settings: Settings | null;
}) {
  const config = settings?.homepage?.discovery_hero;
  const personal = config?.personal !== false;
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState("");
  type Shelf = {
    key: string;
    kits: Pick<StudyKit, "id" | "slug" | "title" | "cover_image">[];
    total: number;
    failed?: boolean;
  };
  const [response, setResponse] = useState<Shelf>();
  const copy = studentCopy(settings);
  const [pins, setPins] = useState<string[]>([]);
  const [pinMessage, setPinMessage] = useState("");
  const [exam, setExam] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    if (!personal) return;
    const load = () => {
      setPins(pinnedExams(readLocal("pins", []), index));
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
  }, [personal, index]);
  const terms = searchTerms(filter);
  const choices = terms.length ? index.filter(([, name]) => matchesText(name, terms)) : index;
  const selected = personal ? index.find(([id]) => id === exam) : undefined;
  const key = !personal
    ? ""
    : selected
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
  const togglePin = (id: string) => {
    const current = pinnedExams(readLocal("pins", []), index);
    const remove = current.includes(id);
    if (!remove && current.length >= pinLimit) {
      setPinMessage(copy.pin_limit);
      return;
    }
    const next = remove ? current.filter(x => x !== id) : [id, ...current];
    saveLocal("pins", next);
    const stored = pinnedExams(readLocal("pins", []), index);
    setPins(stored);
    setPinMessage(stored.includes(id) === remove ? copy.saved_error : "");
  };
  const choose = (id: string) => {
    setExam(id);
    saveLocal("exam", id || null);
    window.dispatchEvent(new Event("arkado-exam"));
    picker.current?.close();
    setFilter("");
  };
  if (!personal && config?.practice_enabled === false) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      {personal && <SavedKits copy={copy}/>}
      {personal && index.length > 0 && (
        <>
          {pins.length > 0 && (
            <div role="group" aria-label={copy.pinned_exams} className="mb-2 flex gap-2 overflow-x-auto">
              {pins.map(id => (
                <button type="button" key={id} aria-pressed={id === exam} onClick={() => choose(id)}
                  className="min-h-11 max-w-[85%] shrink-0 truncate rounded-full border border-stone-200 bg-white px-3 text-sm aria-pressed:border-orange-800 aria-pressed:bg-orange-50">
                  <span aria-hidden="true" className="text-orange-800">★ </span>{index.find(([key]) => key === id)?.[1]}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setOpen(true);
              picker.current?.showModal();
            }}
            className="mb-3 sm:mb-8 flex min-h-11 sm:min-h-14 w-full items-center gap-3 lg:gap-5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-left text-sm font-medium hover:border-orange-600 sm:text-lg"
          >
            <span className="text-orange-700">
              <Glyph size={22} path="M20 12a8 8 0 1 1-8-8M16 12a4 4 0 1 1-4-4M12 12l9-9m-4 1v3h3" />
            </span>
            <span className="flex-1 truncate">{selected?.[1] || copy.choose}</span>
            <Glyph path="m6 9 6 6 6-6" />
          </button>
          <dialog
            aria-label={copy.saved}
            ref={picker}
            onClose={() => {
              setOpen(false);
              setPinMessage("");
              setFilter("");
            }}
            className="fixed inset-0 m-auto w-[min(92vw,32rem)] rounded-2xl bg-white p-4 shadow-xl backdrop:bg-black/40"
          >
            <div className="mb-2 flex items-center justify-between">
              <strong>{copy.choose}</strong>
              <button
                type="button"
                aria-label={copy.close_picker}
                className="size-11 text-2xl"
                onClick={() => picker.current?.close()}
              >
                ×
              </button>
            </div>
            <input
              autoFocus
              type="search"
              className="mb-2 min-h-12 w-full rounded-xl border border-stone-300 px-3"
              aria-label={copy.filter_exam}
              placeholder={copy.filter_exam}
              value={filter}
              maxLength={80}
              onChange={(e) => setFilter(e.target.value)}
            />
            <p role="status" className="py-2 text-sm text-stone-700">{pinMessage || copy.pinned_exams+" · "+pins.length+"/"+pinLimit}</p>
            <div className="max-h-[48dvh] overflow-y-auto overscroll-contain">
              {!filter && (
                <button
                  type="button"
                  className="min-h-11 w-full px-3 text-left font-bold text-orange-800"
                  onClick={() => choose("")}
                >
                  {copy.clear_exam}
                </button>
              )}
              {open &&
                choices.map(([id, name]) => (
                  <div key={id} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={id === exam}
                    onClick={() => choose(id)}
                    className="min-h-12 min-w-0 flex-1 [overflow-wrap:anywhere] rounded-lg px-3 py-2 text-left text-sm hover:bg-stone-100 aria-pressed:bg-orange-50 aria-pressed:font-bold"
                  >
                    {name}
                  </button>
                  <button type="button" aria-label={(pins.includes(id) ? copy.unpin_exam : copy.pin_exam)+" · "+name}
                    aria-pressed={pins.includes(id)} onClick={()=>togglePin(id)}
                    className="size-11 shrink-0 rounded-lg text-xl text-stone-600 hover:bg-orange-50 aria-pressed:text-orange-800">
                    {pins.includes(id) ? "★" : "☆"}
                  </button>
                  </div>
                ))}
              {!choices.length && (
                <p role="status" className="p-3">
                  {copy.empty}
                </p>
              )}
            </div>
          </dialog>
        </>
      )}
      {config?.practice_enabled !== false && (
        <PracticeList
          key={selected?.[0] || "all"}
          exam={selected?.[0]}
          favourites={personal ? pins : []}
          settings={settings}
          mocks={practice}
          compact
        />
      )}
      {key && !ready && (
        <p role="status" className="mt-4">
          {copy.loading}
        </p>
      )}
      {ready?.failed && <p role="alert">{copy.search_error}</p>}
      {kits.length > 0 && (
        <>
          <div className="mb-2 mt-6 flex items-center justify-between">
            <h2 className="text-[22px] font-bold tracking-tight sm:text-3xl">
              {selected ? copy.exam_kits : copy.recent}
            </h2>
            {!selected && (
              <details className="relative">
                <summary
                  aria-label={copy.history_options}
                  className="grid size-11 cursor-pointer list-none place-items-center tracking-widest"
                >
                  •••
                </summary>
                <button
                  type="button"
                  className="absolute right-0 z-10 min-h-12 whitespace-nowrap rounded-xl border border-stone-200 bg-white px-4 text-sm shadow-lg"
                  onClick={() => {
                    setRecent([]);
                    saveLocal("recent", null);
                  }}
                >
                  {copy.clear}
                </button>
              </details>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {kits.slice(0, selected ? 6 : 3).map((k) => (
              <KitTile key={k.id} kit={k} />
            ))}
          </div>
          {selected && ready && ready.total > 6 && (
            <Link
              href={"/course/" + (kits[0].slug || kits[0].id) + "#choose-kits"}
              className="inline-block py-3 font-semibold text-orange-800"
            >
              {copy.builder} ({ready.total}) →
            </Link>
          )}
        </>
      )}
    </section>
  );
}
function KitTile({ kit }: { kit: Pick<StudyKit, "id" | "title" | "slug" | "cover_image"> }) {
  const [failed, setFailed] = useState(false);
  const [title, ...rest] = kit.title.split(/\s*[:：]\s*|\s+[—-]\s+/);
  return (
    <Link
      href={"/course/" + (kit.slug || kit.id)}
      aria-label={kit.title}
      title={kit.title}
      prefetch={false}
      className="flex min-w-0 items-center gap-3 lg:gap-5 rounded-xl border border-stone-200 bg-white p-3 lg:p-4 hover:border-orange-500"
    >
      <span className="grid h-20 w-14 lg:h-28 lg:w-20 shrink-0 place-items-center overflow-hidden rounded-md bg-orange-50 text-orange-800">
        {kit.cover_image && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            loading="lazy"
            decoding="async"
            width={48}
            height={64}
            className="size-full object-contain"
            alt=""
            src={kit.cover_image}
            onError={() => setFailed(true)}
          />
        ) : (
          <Glyph size={24} path="M4 4h6l2 2 2-2h6v16h-6l-2 1-2-1H4ZM12 6v15" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <strong className="line-clamp-2 text-base lg:text-xl leading-tight">{title}</strong>
        <span className="mt-1 line-clamp-2 text-sm lg:text-base leading-tight text-stone-600">
          {rest.join(" · ")}
        </span>
      </span>
      <Glyph path="m9 6 6 6-6 6" />
    </Link>
  );
}
export function HomeExtras({
  courses,
  categories,
  settings,
}: {
  courses: StudyKit[];
  categories: Category[];
  settings: Settings | null;
}) {
  const copy = studentCopy(settings);
  const config = settings?.homepage?.discovery_hero;
  const upcoming = list(config?.upcoming_ids)
    .map((id) => courses.find((k) => k.id === id || k.slug === id))
    .filter((k): k is StudyKit => !!k)
    .slice(0, 8);
  const states = categories.filter((c) => list(config?.state_ids).includes(c.id));
  const reviews = (config?.testimonials || "")
    .split("\n")
    .map((line) => line.split("|"))
    .filter(([name, text]) => name?.trim() && text?.trim())
    .slice(0, 6);
  const community = getWhatsAppCommunity(settings?.social?.whatsapp_community_url);
  const channel = community || getWhatsAppChannel(settings?.social?.whatsapp_channel_url);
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
          {community ? "Join WhatsApp Community" : copy.community} ↗
        </a>
      )}
    </div>
  );
}
