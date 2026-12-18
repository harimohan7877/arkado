import { prefixInitial } from "@/lib/discovery";
import type { Category, StudyKit, Exam } from "./store-types";
import { normalizeSearch } from "./discovery";

export type Results = {
  kits: StudyKit[];
  exams: Exam[];
  categories: Category[];
  mocks: { id: string; name: string; href: string }[];
  mockTotal: number;
  total: number;
  suggestion: string;
  failed?: boolean;
  degraded?: boolean;
  partialCatalog?: boolean;
};
export const empty: Results = {
  kits: [],
  exams: [],
  categories: [],
  mocks: [],
  mockTotal: 0,
  total: 0,
  suggestion: "",
};
export function searchKey(input: string, page = 0, directory = false) {
  const q = normalizeSearch(input.slice(0, 100));
  if (!q && !page) return "";
  return (
    "/api/search-suggest?q=" +
    encodeURIComponent(q) +
    (page
      ? "&view=grid&page=" + page
      : directory
        ? "&view=directory"
        : prefixInitial.test(q)
          ? "&view=prefix"
          : "")
  );
}
type Entry = { until: number; data: Results };
const memory = new Map<string, Entry>();
const maxEntries = 48;
export function cachedSearch(key: string) {
  const hit = memory.get(key);
  if (hit && hit.until > Date.now()) return hit.data;
  memory.delete(key);
}
function store(key: string, entry: Entry) {
  memory.delete(key);
  memory.set(key, entry);
  if (memory.size > maxEntries) memory.delete(memory.keys().next().value!);
}

// Persist only public prefix shards, never a user's long search terms.
type Shard = { until: number; rows: Record<string, Results> };
let db: Promise<IDBDatabase> | undefined;
function database() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("arkado-public-prefix-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("prefix");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  }));
}
async function restore(letter: string) {
  const databaseHandle = await database();
  return new Promise<Shard | undefined>((resolve, reject) => {
    const req = databaseHandle.transaction("prefix").objectStore("prefix").get(letter);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function save(letter: string, shard: Shard) {
  const handle = await database();
  handle.transaction("prefix", "readwrite").objectStore("prefix").put(shard, letter);
}
export async function localSearch(key: string) {
  const hit = cachedSearch(key);
  if (hit) return hit;
  const params = new URLSearchParams(key.split("?")[1]);
  const q = params.get("q");
  if (!q || q.length > 2 || !prefixInitial.test(q[0]) || key !== searchKey(q)) return;
  const shard = await Promise.race([
    restore(q[0]).catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(resolve, 50)),
  ]);
  if (!shard || shard.until <= Date.now()) return;
  for (const [term, data] of Object.entries(shard.rows))
    store(searchKey(term), { until: shard.until, data });
  return cachedSearch(key);
}
export function rememberSearch(
  key: string,
  response: Results & { prefixes?: Record<string, Results> }
) {
  if (response.failed) return;
  const { prefixes, ...data } = response;
  const until = Date.now() + (response.degraded ? 15000 : 120000);
  store(key, { until, data });
  if (!prefixes) return;
  const letter = new URLSearchParams(key.split("?")[1]).get("q")!;
  for (const [term, result] of Object.entries(prefixes))
    store(searchKey(term), { until, data: result });
  void save(letter, { until, rows: { [letter]: data, ...prefixes } }).catch(() => {});
}
