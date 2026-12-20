import {filterKits,readFilters} from "@/lib/kit-filters";
import { KIT_PAGE_SIZE } from "@/lib/pagination";
import { prefixInitial } from "@/lib/discovery";
import { NextResponse } from "next/server";
import { getPublicCatalog } from "@/lib/store-data";
import { searchTerms, suggestQuery } from "@/lib/discovery";
import { directory, searchMocks } from "@/lib/search-directory";
import { prefixCache } from "@/lib/search-prefix";
import { searchSource } from "@/lib/search-source";
import { summarizeHomeCourse } from "@/lib/home-data";

import { getSearchIndex } from "@/lib/search-index";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const terms = searchTerms(params.get("q") ?? "");
  const page = Math.max(1, Math.min(10000, Math.floor(Number(params.get("page"))) || 1));
  const size = params.get("view") === "grid" ? KIT_PAGE_SIZE : 5;
  const view = params.get("view");
  try {
    if (view === "shelf") {
      const index = getSearchIndex(await getPublicCatalog());
      const exam = params.get("exam");
      const ids = [...new Set(params.getAll("recent").slice(0, 4))];
      const items = index.shelf(exam, ids);
      return NextResponse.json(
        {
          kits: items.slice(0, 6).map(({ id, slug, title, cover_image }) => ({ id, slug, title, cover_image })),
          total: items.length,
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
    const isPrefix =
      view === "prefix" && page === 1 && terms.length === 1 && prefixInitial.test(terms[0]);
    const cache = isPrefix ? await prefixCache(terms[0]) : undefined;
    const headers = { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=60" };
    if (cache?.hit) return NextResponse.json(cache.hit, { headers });
    const {
      values: [catalog, tree, registry],
      degraded, partialCatalog,
    } = await searchSource({ kitsOnly: view === "grid" && terms.length === 0 });
    const index = getSearchIndex(catalog);
    function result(words: string[]) {
      const found = index.find(words);
      const courses = view === "grid" ? filterKits(found,readFilters(params)) : found;
      const { mocks, mockTotal } = searchMocks(words, registry);
      const { categories, exams } = directory(
        tree,
        words,
        index.prices,
        view === "directory" ? 20 : 5
      );
      const start = (page - 1) * size;
      const kits = courses.slice(start, start + size).map((c) => {
        if (view === "grid") return summarizeHomeCourse(c);
        const {
          id,
          slug,
          title,
          price,
          original_price,
          discount_percent,
          cover_image,
          badge,
          format,
          short_description,
        } = c;
        return {
          id,
          slug,
          title,
          price,
          original_price,
          discount_percent,
          cover_image,
          badge,
          format,
          short_description: short_description?.slice(0, 120),
          exam_id: String(c.exam_id ?? ""),
        };
      });
      return {
        kits,
        total: courses.length,
        mocks,
        mockTotal,
        categories,
        exams,
        suggestion:
          courses.length || mocks.length || exams.length || categories.length
            ? ""
            : suggestQuery(words),
      };
    }
    const data = result(terms);
    // At most four common continuations. Other pairs use the normal query.
    const prefixes: Record<string, ReturnType<typeof result>> = {};
    if (isPrefix) {
      for (const q of index.continuations(terms[0])) prefixes[q] = result([q]);
    }
    const response = isPrefix ? { ...data, prefixes } : data;
    if (!degraded) cache?.publish?.(response);
    return NextResponse.json(degraded ? { ...response, degraded, partialCatalog } : response, {
      headers: degraded ? { "Cache-Control": "public, s-maxage=15" } : headers,
    });
  } catch {
    return NextResponse.json(
      {
        ...searchMocks(terms),
        exams: [],
        categories: [],
        kits: [],
        total: 0,
        suggestion: "",
        failed: true,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
