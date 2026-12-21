import { after } from "next/server";
import {savedKits} from "./catalog-snapshot";
import { unstable_cache } from "next/cache";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isFallbackCatalog, getPublicCatalog, getStoreData, coverToR2 } from "./store-data";
import { getPublicSettings } from "./home-data";
import type { Tree } from "./search-directory";
import type { StudyKit } from "./store-types";

// Reuse one refresh per warm worker, even for different queries.
// Never put a partial read into the shared commerce catalog.

let tree: Promise<Tree[]> | undefined;
function localTree() {
  return (tree ??= readFile(join(process.cwd(), "data/categories.json"), "utf8").then((raw) =>
    (JSON.parse(raw) as Tree[]).map((c) => ({ ...c, logo_url: coverToR2(c.logo_url) }))
  ));
}

async function bounded<T>(read: Promise<T>, fallback: () => Promise<T>, ms = 750) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback()), ms);
  });
  try {
    return await Promise.race([read, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

// Cache only a public projection, never the admin tree or paid links.
const readDirectory = unstable_cache(
  async () => {
    const rows = await getStoreData<Tree[]>("categories", "data/categories.json", [], { publicGroups: true });
    if (!rows?.length) throw new Error("Directory unavailable");
    return rows
      .filter((c) => c.is_active)
      .map(({ id, name, name_hi, logo_url, icon, state_or_group, is_active, boards }) => ({
        id,
        name,
        name_hi,
        logo_url,
        icon,
        state_or_group,
        is_active,
        boards: (boards ?? [])
          .filter((b) => b.is_active)
          .map(({ name, short_name, is_active, exams }) => ({
            name,
            short_name,
            is_active,
            exams: (exams ?? [])
              .filter((e) => e.is_active)
              .map(({ id, name, short_name, slug, meta_title, is_active }) => ({
                id,
                name,
                short_name,
                slug,
                meta_title,
                is_active,
              })),
          })),
      })) as Tree[];
  },
  ["search-public-tree-v1"],
  { revalidate: 300, tags: ["arkado-search-tree"] }
);

let treePending: Promise<Tree[]> | undefined;
function searchTree(mark: () => void) {
  treePending ??= readDirectory().finally(() => {
    treePending = undefined;
  });
  return bounded(treePending, localTreeWithFlag).catch(localTreeWithFlag);
  function localTreeWithFlag() {
    mark();
    return localTree();
  }
}

export async function searchSource({ kitsOnly = false } = {}) {
  let degraded = false;
  let partialCatalog = false;
  const mark = () => {
    degraded = true;
  };
  const catalog = getPublicCatalog();
  const values = await Promise.all([
    bounded<Partial<StudyKit>[]>(catalog, () => {
      mark();
      partialCatalog = true;
      return savedKits();
    }, 1250),
    // Empty grid searches cannot return directory or mock matches.
    kitsOnly ? [] : searchTree(mark),
    kitsOnly ? undefined : bounded(
      getPublicSettings().then((s) => s.paper_cbts),
      async () => {
        mark();
        return undefined;
      }
    ),
  ]);
  // Keep the same read alive only when the search deadline wins.
  if (partialCatalog) {
    after(async () => { await catalog.catch(() => undefined); });
  }
  partialCatalog ||= isFallbackCatalog(values[0]);
  return { values, degraded: degraded || partialCatalog, partialCatalog };
}
