import type { Metadata } from "next";
import Link from "next/link";
import CartNavbar from "@/components/CartNavbar";
import PracticeList from "@/components/PracticeList";
import { matchesText, searchTerms } from "@/lib/discovery";
import { studentCopy } from "@/lib/student-ui";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { listKitDemos } from "@/lib/free-mocks/library";
import { getPublicCatalog } from "@/lib/store-data";
import { getPublicSettings } from "@/lib/home-data";
import { getWhatsAppChannel } from "@/lib/public-social-links";

export const metadata: Metadata = {
  title: "Free CBT Mock Tests",
  description:
    "Explore free timed exam practice and search for CBT previews linked to Arkado study kits.",
  alternates: { canonical: "/free-mock-tests" },
};

const PAGE_SIZE = 18;

type Props = {
  searchParams: Promise<{
    q?: string | string[];
    page?: string | string[];
    lang?: string;
    kind?: string;
  }>;
};

function pageHref(query: string, page: number, lang: string, kind: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (lang) params.set("lang", lang);
  if (kind) params.set("kind", kind);
  if (page > 1) params.set("page", String(page));
  return `/free-mock-tests${params.size ? `?${params}` : ""}#kit-demos`;
}

export default async function FreeMockTestsPage({ searchParams }: Props) {
  const { q, page, lang: language, kind: type } = await searchParams;
  const lang = language === "hi" || language === "en" ? language : "";
  const kind = type === "mock" || type === "subject" ? type : "";
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const terms = searchTerms(query);
  const [catalogue, settings] = await Promise.all([
    getPublicCatalog().catch(() => []),
    getPublicSettings(),
  ]);
  const whatsappChannel = getWhatsAppChannel(settings.social?.whatsapp_channel_url);
  const copy = studentCopy(settings);
  const matches = listKitDemos(catalogue).filter(({ title, kit, language }) => {
    if (lang === "hi" && !/hindi|हिन्?दी|हिंदी|bilingual/i.test(language)) return false;
    if (lang === "en" && !/english|अंग्रेजी|bilingual/i.test(language)) return false;
    if (kind === "mock" && !/mock test/i.test(title)) return false;
    if (kind === "subject" && !/MCQs?/i.test(title)) return false;
    return matchesText(title + " " + kit, terms);
  });
  const practice = FREE_MOCKS.filter((m) =>
    matchesText(m.name + " " + m.group + " " + m.id, terms)
  );
  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const requestedPage = typeof page === "string" && /^\d{1,6}$/.test(page) ? Number(page) : 1;
  const currentPage = Math.max(1, Math.min(requestedPage, totalPages));
  const results = matches.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <>
      <CartNavbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <h1 className="mt-3 text-3xl font-black tracking-tight text-stone-950 sm:text-5xl">
          {copy.library}
        </h1>
        <p className="mt-3 max-w-2xl leading-7 text-stone-700">
          Find a CBT preview for your kit or start a 20-question exam practice set.
        </p>
        {whatsappChannel && (
          <a
            href={whatsappChannel}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-amber-900 underline"
          >
            {copy.community}
          </a>
        )}
        <form action="/free-mock-tests" className="mt-5 flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="mock-search"
              className="mb-1 block text-sm font-semibold text-stone-800"
            >
              Search by exam, subject or kit
            </label>
            <input
              id="mock-search"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={100}
              className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-stone-950"
            />
          </div>
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-amber-800 px-4 font-semibold text-white hover:bg-amber-900"
          >
            Search
          </button>
          <div className="flex w-full flex-wrap gap-2 text-sm">
            <select
              name="lang"
              aria-label="Kit language"
              defaultValue={lang}
              className="min-h-11 rounded-lg border border-stone-300 px-3"
            >
              <option value="">All kit languages</option>
              <option value="hi">Hindi</option>
              <option value="en">English</option>
            </select>
            <select
              name="kind"
              aria-label="Kit type"
              defaultValue={kind}
              className="min-h-11 rounded-lg border border-stone-300 px-3"
            >
              <option value="">All kit types</option>
              <option value="mock">Mock packs</option>
              <option value="subject">MCQ books</option>
            </select>
            {(query || kind || lang) && (
              <Link href="/free-mock-tests" className="inline-flex min-h-11 items-center underline">
                Clear filters
              </Link>
            )}
          </div>
        </form>
        <h2 className="mt-8 text-xl font-bold text-stone-950">{copy.timed_sets}</h2>
        <PracticeList
          mocks={practice.map(({ id, name, minutes, group, questions }) => ({
            id,
            name,
            minutes,
            group,
            count: questions.length,
          }))}
        />
        <section id="kit-demos" aria-labelledby="kit-demos-heading" className="mt-10 scroll-mt-28">
          <h2 id="kit-demos-heading" className="text-xl font-bold text-stone-950">
            {copy.kit_previews}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {matches.length} {matches.length === 1 ? "kit" : "kits"} with a preview
            {query ? ` matching “${query}”` : ""}. Some kits share an exam preview.
          </p>
          {results.length === 0 ? (
            <p className="mt-3 text-sm text-stone-700">
              {query
                ? "Try a broader exam or subject name."
                : "You can still try the exam practice sets above."}{" "}
              {query && (
                <Link href="/free-mock-tests#kit-demos" className="font-semibold underline">
                  Clear search
                </Link>
              )}
            </p>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {results.map(({ kit, title, language, href,shared }) => (
                <li key={kit} className="rounded-xl border border-stone-200 bg-white p-4">
                  <h3 className="font-bold text-stone-950">{title}</h3>
                  {shared && <span className="inline-block rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">{copy.shared}</span>}
                  {language && <p className="mt-1 text-sm text-stone-600">{language}</p>}
                  <div className="mt-2 flex flex-wrap gap-x-4 text-sm font-semibold text-amber-900">
                    <a href={href} className="inline-flex min-h-11 items-center underline">
                      Open CBT preview<span className="sr-only"> for {title}</span>
                    </a>
                    <Link
                      href={`/course/${kit}`}
                      prefetch={false}
                      className="inline-flex min-h-11 items-center underline"
                    >
                      View kit<span className="sr-only">: {title}</span>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {totalPages > 1 && (
            <nav
              aria-label="Kit preview pages"
              className="mt-5 flex items-center gap-4 text-sm font-semibold text-stone-800"
            >
              {currentPage > 1 && (
                <Link
                  prefetch={false}
                  href={pageHref(query, currentPage - 1, lang, kind)}
                  className="inline-flex min-h-11 items-center underline"
                >
                  Previous
                </Link>
              )}
              <span>
                Page {currentPage} of {totalPages}
              </span>
              {currentPage < totalPages && (
                <Link
                  prefetch={false}
                  href={pageHref(query, currentPage + 1, lang, kind)}
                  className="inline-flex min-h-11 items-center underline"
                >
                  Next
                </Link>
              )}
            </nav>
          )}
        </section>
      </main>
    </>
  );
}
