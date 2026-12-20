import { practiceLaunch } from "@/lib/free-mocks/library";
import {practiceInfo} from "@/lib/practice-dashboard";
import type { Metadata } from "next";
import Link from "next/link";
import CartNavbar from "@/components/CartNavbar";
import PracticeList from "@/components/PracticeList";
import { matchesText, searchTerms } from "@/lib/discovery";
import { studentCopy } from "@/lib/student-ui";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { checkedPractice } from "@/lib/free-mocks/r2-index";
import legacyPreviews from "@/data/legacy-cbt-previews.json";
import { listPaperCbts, paginationNumbers } from "@/lib/free-mocks/papers";
import { getPublicSettings } from "@/lib/home-data";
import { getWhatsAppCommunity, getWhatsAppChannel } from "@/lib/public-social-links";

export const metadata: Metadata = {
  title: "Free CBT Mock Tests",
  description:
    "Explore free timed practice and verified CBTs by exam paper.",
  alternates: { canonical: "/free-mock-tests" },
};

const PAGE_SIZE = 18;

type Props = {
  searchParams: Promise<{
    q?: string | string[];
    page?: string | string[];
    lang?: string;
  }>;
};

function pageHref(query: string, page: number, lang: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (lang) params.set("lang", lang);
  if (page > 1) params.set("page", String(page));
  return `/free-mock-tests${params.size ? `?${params}` : ""}#kit-demos`;
}

export default async function FreeMockTestsPage({ searchParams }: Props) {
  const { q, page, lang: language } = await searchParams;
  const lang = language === "hi" || language === "en" ? language : "";
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const terms = searchTerms(query);
  const settings = await getPublicSettings();
  const community = getWhatsAppCommunity(settings.social?.whatsapp_community_url);
  const whatsappChannel = community || getWhatsAppChannel(settings.social?.whatsapp_channel_url);
  const copy = studentCopy(settings);
  const verified = listPaperCbts(settings.paper_cbts);
  const verifiedPaths = new Set(verified.map(({ href }) => href));
  const indexedPaths = new Set(checkedPractice.map(entry => entry.href));
  const matches = [
    ...verified.map((entry) => ({ ...entry, verified: true, terms: entry.title })),
    ...checkedPractice.filter(({ href }) => !verifiedPaths.has(href)),
    ...legacyPreviews
      .filter(({ href }) => !verifiedPaths.has(href) && !indexedPaths.has(href))
      .map((entry) => ({ ...entry, language: "" as const, verified: false })),
  ].filter((entry) =>
    (!lang || entry.language === lang || entry.language === "bilingual") && matchesText(entry.terms, terms)
  );
  const practice = FREE_MOCKS.filter((m) =>
    lang !== "hi" && matchesText(m.name + " " + m.group + " " + m.id, terms)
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
          Start a short 20-question drill, or browse paper CBTs and kit previews by exam and question language.
        </p>
        {whatsappChannel && (
          <a
            href={whatsappChannel}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-amber-900 underline"
          >
            {community ? "Join WhatsApp Community ↗" : copy.community}
          </a>
        )}
        <form action="/free-mock-tests" className="mt-5 flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="mock-search"
              className="mb-1 block text-sm font-semibold text-stone-800"
            >
              Search by exam or paper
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
              aria-label="Question language"
              defaultValue={lang}
              className="min-h-11 rounded-lg border border-stone-300 px-3"
            >
              <option value="">All question languages</option>
              <option value="hi">Hindi</option>
              <option value="en">English</option>
            </select>
            {(query || lang) && (
              <Link href="/free-mock-tests" className="inline-flex min-h-11 items-center underline">
                Clear filters
              </Link>
            )}
          </div>
        </form>
        {practice.length > 0 && <>
        <h2 className="mt-8 text-xl font-bold text-stone-950">{copy.timed_sets} · English</h2>
        <PracticeList
          settings={settings}
          mocks={practice.map(practiceInfo)}
        />
        </>}
        <section id="kit-demos" aria-labelledby="kit-demos-heading" className="mt-10 scroll-mt-28">
          <h2 id="kit-demos-heading" className="text-xl font-bold text-stone-950">
            Paper CBTs and kit previews
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {matches.length} {matches.length === 1 ? "result" : "results"}{query ? ` matching “${query}”` : ""}
          </p>
          {results.length === 0 ? (
            <p className="mt-3 text-sm text-stone-700">
              {query
                ? "Try a broader exam or paper name."
                : "Try another question language or clear the filters."}{" "}
              {lang === "hi" && (
                <Link href={pageHref(query, 1, "en")} className="mr-3 font-semibold underline">
                  Show English practice instead
                </Link>
              )}
              {query && (
                <Link href="/free-mock-tests#kit-demos" className="font-semibold underline">
                  Clear search
                </Link>
              )}
            </p>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {results.map(({ title, language, href, verified }) => (
                <li key={href} className="rounded-xl border border-stone-200 bg-white p-4">
                  <h3 className="font-bold text-stone-950">{title}</h3>
                  <p className="text-xs text-stone-600">{verified ? "Verified paper CBT" : indexedPaths.has(href) ? "Exam CBT preview" : "Study kit preview"}</p>
                  {language && <p className="mt-1 text-sm text-stone-600">
                    {language === "en" ? "English" : language === "hi" ? "Hindi" : "Hindi & English"} questions
                  </p>}
                  <a href={practiceLaunch(href)} className="mt-2 inline-flex min-h-11 items-center font-semibold text-amber-900 underline">
                    {verified ? "Start CBT" : "Open preview"}<span className="sr-only"> for {title}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {totalPages > 1 && (
            <nav aria-label="Paper CBT pages" className="mt-5 flex flex-wrap items-center gap-1 text-sm font-semibold text-stone-800">
              {currentPage > 1 && (
                <Link prefetch={false} href={pageHref(query, currentPage - 1, lang)}
                  aria-label="Previous page" className="grid h-11 w-9 place-items-center rounded border" >‹</Link>
              )}
              {paginationNumbers(currentPage, totalPages).map((pageNumber) => {
                if (typeof pageNumber !== "number") return <span key={pageNumber} aria-hidden="true">…</span>;
                if (pageNumber === currentPage) return (
                  <span key={pageNumber} aria-current="page"
                    className="grid h-11 min-w-9 place-items-center rounded bg-amber-800 px-1 text-white">{pageNumber}</span>
                );
                return (
                  <Link key={pageNumber} prefetch={false} href={pageHref(query, pageNumber, lang)}
                    aria-label={`Page ${pageNumber}`} className="grid h-11 min-w-9 place-items-center rounded border px-1">{pageNumber}</Link>
                );
              })}
              {currentPage < totalPages && (
                <Link prefetch={false} href={pageHref(query, currentPage + 1, lang)}
                  aria-label="Next page" className="grid h-11 w-9 place-items-center rounded border">›</Link>
              )}
            </nav>
          )}
        </section>
      </main>
    </>
  );
}
