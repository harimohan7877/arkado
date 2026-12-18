import type { Category, Exam } from "./store-types";
import { normalizeSearch, matchesNormalized, indexedText } from "./discovery";
import { examSlug } from "./exam-slug";
import { FREE_MOCKS } from "./free-mocks";
import { listPaperCbts, type PaperCbtRegistry } from "./free-mocks/papers";
import { checkedPractice } from "./free-mocks/r2-index";
import previews from "@/data/legacy-cbt-previews.json";

export type Tree = Category & {
  boards?: { is_active: boolean; name: string; short_name?: string; exams?: Exam[] }[];
};
type Item = { name: string; aliases?: string; extra?: string };
function ranked<T extends Item>(rows: T[], terms: string[], limit: number) {
  const query = terms.join(" ");
  if (!query) return [];
  const groups: T[][] = [[], [], [], []];
  for (const row of rows) {
    const name = normalizeSearch(row.name || "");
    const alias = normalizeSearch(row.aliases || "");
    if (!matchesNormalized(indexedText([row.name, row.aliases, row.extra].join(" ")), terms))
      continue;
    const score =
      name === query || alias === query
        ? 0
        : name.startsWith(query) || alias.startsWith(query)
          ? 1
          : name.includes(query) || alias.includes(query)
            ? 2
            : 3;
    groups[score].push(row);
  }
  return groups.flat().slice(0, limit);
}

export function directory(
  tree: Tree[],
  terms: string[],
  prices: Map<string, number>,
  limit: number
) {
  const active = tree.filter((c) => c.is_active);
  const categories = ranked(
    active.map(({ id, name, name_hi, state_or_group, logo_url, icon }) => ({
      id,
      name,
      name_hi,
      state_or_group,
      logo_url,
      icon,
      aliases: name_hi,
      extra: [state_or_group, id].join(" "),
    })),
    terms,
    3
  ).map(({ id, name, name_hi, state_or_group, logo_url, icon }) => ({
    id,
    name,
    name_hi,
    state_or_group,
    logo_url,
    icon,
  }));
  const rows = active.flatMap((c) =>
    (c.boards || [])
      .filter((b) => b.is_active)
      .flatMap((b) =>
        (b.exams || [])
          .filter((e) => e.is_active)
          .map((e) => {
            const board = b.short_name || b.name;
            return {
              id: String(e.id),
              name: e.name,
              slug: examSlug(e),
              board,
              aliases: e.short_name,
              extra: [board, b.name, examSlug(e)].join(" "),
            };
          })
      )
  );
  const exams = ranked(rows, terms, limit).map(({ id, name, slug, board }) => ({
    id,
    name,
    slug,
    board,
    min_price: prices.get(id) ?? null,
  }));
  return { categories, exams };
}

export function searchMocks(terms: string[], registry?: PaperCbtRegistry) {
  if (!terms.length) return { mocks: [], mockTotal: 0 };
  const verified = listPaperCbts(registry);
  const paths = new Set(verified.map((v) => v.href));
  const indexed = new Set(checkedPractice.map(p => p.href));
  const rows = [
    ...verified.map((v) => ({ id: v.href, href: v.href, name: v.title, extra: "" })),
    ...FREE_MOCKS.map((m) => ({
      id: m.id,
      href: "/free-mock-tests/" + m.id,
      name: m.name,
      extra: m.group + " " + m.id,
    })),
    ...checkedPractice.filter(p => !paths.has(p.href))
      .map(p => ({ id: p.href, href: p.href, name: p.title, extra: "" })),
    ...previews
      .filter((p) => !paths.has(p.href) && !indexed.has(p.href))
      .map((p) => ({ id: p.href, href: p.href, name: p.title, extra: p.terms })),
  ];
  const matches = ranked(rows, terms, rows.length);
  return {
    mocks: matches.slice(0, 5).map(({ id, name, href }) => ({ id, name, href })),
    mockTotal: matches.length,
  };
}
