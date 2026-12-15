import { NextResponse } from "next/server";
import { getPublicCatalog } from "@/lib/store-data";
import { matchesText, searchTerms, suggestQuery } from "@/lib/discovery";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { summarizeHomeCourse } from "@/lib/home-data";

import { getSearchIndex } from "@/lib/search-index";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const terms = searchTerms(params.get("q") ?? "");
  const page = Math.max(1, Math.min(10000, Math.floor(Number(params.get("page"))) || 1));
  const size = params.get("view") === "grid" ? 24 : 5;
  const mocks = FREE_MOCKS.filter(
    (m) => terms.length && matchesText(m.name + " " + m.group + " " + m.id, terms)
  ).map(({ id, name }) => ({ id, name }));
  try {
    const index = getSearchIndex(await getPublicCatalog());
    if (params.get("view") === "shelf") {
      const exam = params.get("exam");
      const ids = [...new Set(params.getAll("recent").slice(0, 4))];
      const items = index.shelf(exam, ids);
      return NextResponse.json(
        {
          kits: items.slice(0, 6).map(({ id, slug, title }) => ({ id, slug, title })),
          total: items.length,
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    const courses = index.find(terms);
    const start = (page - 1) * size;
    return NextResponse.json(
      {
        kits: courses.slice(start, start + size).map(summarizeHomeCourse),
        total: courses.length,
        mocks,
        suggestion: courses.length || mocks.length ? "" : suggestQuery(terms),
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch {
    return NextResponse.json(
      { mocks, kits: [], total: 0, suggestion: "", failed: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
