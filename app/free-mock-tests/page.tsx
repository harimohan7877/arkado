import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { listKitDemos } from "@/lib/free-mocks/library";
import { getPublicCatalog } from "@/lib/store-data";
import { getPublicSettings } from "@/lib/home-data";
import { getWhatsAppChannel } from "@/lib/public-social-links";

export const metadata: Metadata = {
  title: "Free CBT Mock Tests",
  description: "Explore free timed exam practice and search for CBT previews linked to Arkado study kits.",
  alternates: { canonical: "/free-mock-tests" },
};

const PAGE_SIZE = 18;

type Props = { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> };

function pageHref(query: string, page: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  return `/free-mock-tests${params.size ? `?${params}` : ""}#kit-demos`;
}

export default async function FreeMockTestsPage({ searchParams }: Props) {
  const { q, page } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const terms = query.toLocaleLowerCase("en-IN").split(/\s+/).filter(Boolean);
  const [catalogue, settings] = await Promise.all([
    getPublicCatalog().catch(() => []),
    getPublicSettings(),
  ]);
  const whatsappChannel = getWhatsAppChannel(settings.social?.whatsapp_channel_url);
  const matches = listKitDemos(catalogue).filter(({ title, kit }) =>
    terms.every((term) => `${title} ${kit}`.toLocaleLowerCase("en-IN").includes(term)),
  );
  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const requestedPage = typeof page === "string" && /^\d{1,6}$/.test(page) ? Number(page) : 1;
  const currentPage = Math.max(1, Math.min(requestedPage, totalPages));
  const results = matches.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-amber-900 hover:underline">← Back to Arkado</Link>
      <h1 className="mt-3 text-3xl font-black tracking-tight text-stone-950 sm:text-5xl">Free CBT Mock Tests</h1>
      <p className="mt-3 max-w-2xl leading-7 text-stone-700">Find a CBT preview for your kit or start a 20-question exam practice set.</p>
      {whatsappChannel && (
        <a href={whatsappChannel} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-amber-900 underline">
          Follow Arkado Exam Updates on WhatsApp
        </a>
      )}
      <form action="/free-mock-tests#kit-demos" className="mt-5 flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="mock-search" className="mb-1 block text-sm font-semibold text-stone-800">Search by exam, subject or kit</label>
          <input id="mock-search" name="q" type="search" defaultValue={query} maxLength={100} className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-stone-950" />
        </div>
        <button type="submit" className="min-h-11 rounded-lg bg-amber-800 px-4 font-semibold text-white hover:bg-amber-900">Search</button>
      </form>

      <h2 className="mt-8 text-xl font-bold text-stone-950">20-question exam practice</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        {FREE_MOCKS.map((mock) => (
          <li key={mock.id}>
            <Link href={`/free-mock-tests/${mock.id}`} prefetch={false} className="group flex h-full min-h-28 items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-5 transition hover:border-amber-700 focus-visible:outline-2 focus-visible:outline-amber-800 active:scale-[0.99]">
              <div>
                <p className="text-sm font-semibold text-amber-900">{mock.group}</p>
                <h3 className="mt-1 text-lg font-bold text-stone-950">{mock.name}</h3>
                <p className="mt-1 text-sm text-stone-600">{mock.questions.length} questions · {mock.minutes} minutes</p>
              </div>
              <ArrowRightIcon size={18} className="shrink-0 text-amber-800" />
            </Link>
          </li>
        ))}
      </ul>
      <section id="kit-demos" aria-labelledby="kit-demos-heading" className="mt-10 scroll-mt-28">
        <h2 id="kit-demos-heading" className="text-xl font-bold text-stone-950">Study kit CBT previews</h2>
        <p className="mt-1 text-sm text-stone-600">{matches.length} {matches.length === 1 ? "kit" : "kits"} with a preview{query ? ` matching “${query}”` : ""}. Some kits share an exam preview.</p>
        {results.length === 0 ? (
          <p className="mt-3 text-sm text-stone-700">{query ? "Try a broader exam or subject name." : "You can still try the exam practice sets above."} {query && <Link href="/free-mock-tests#kit-demos" className="font-semibold underline">Clear search</Link>}</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {results.map(({ kit, title, language, href }) => (
              <li key={kit} className="rounded-xl border border-stone-200 bg-white p-4">
                <h3 className="font-bold text-stone-950">{title}</h3>
                {language && <p className="mt-1 text-sm text-stone-600">{language}</p>}
                <div className="mt-2 flex flex-wrap gap-x-4 text-sm font-semibold text-amber-900">
                  <a href={href} className="inline-flex min-h-11 items-center underline">Open CBT preview<span className="sr-only"> for {title}</span></a>
                  <Link href={`/course/${kit}`} prefetch={false} className="inline-flex min-h-11 items-center underline">View kit<span className="sr-only">: {title}</span></Link>
                </div>
              </li>
            ))}
          </ul>
        )}
        {totalPages > 1 && (
          <nav aria-label="Kit preview pages" className="mt-5 flex items-center gap-4 text-sm font-semibold text-stone-800">
            {currentPage > 1 && <Link prefetch={false} href={pageHref(query, currentPage - 1)} className="inline-flex min-h-11 items-center underline">Previous</Link>}
            <span>Page {currentPage} of {totalPages}</span>
            {currentPage < totalPages && <Link prefetch={false} href={pageHref(query, currentPage + 1)} className="inline-flex min-h-11 items-center underline">Next</Link>}
          </nav>
        )}
      </section>
    </main>
  );
}
