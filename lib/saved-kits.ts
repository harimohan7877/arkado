import { readLocal } from "./study-progress";

export type Bookmark = { id: string; slug: string; title: string };
export const maximumSaved = 40;
export function bookmarks(value: unknown): Bookmark[] {
  const seen = new Set<string>();
  const items: Bookmark[] = [];
  if (Array.isArray(value))
    for (const item of value) {
      const { id, slug, title } = item ?? {};
      if (
        typeof id !== "string" ||
        !id ||
        id.length > 200 ||
        seen.has(id) ||
        typeof slug !== "string" ||
        !/^[a-z0-9_-]{1,200}$/i.test(slug) ||
        typeof title !== "string" ||
        !title.trim()
      )
        continue;
      seen.add(id);
      items.push({ id, slug, title: title.slice(0, 320) });
      if (items.length === maximumSaved) break;
    }
  return items;
}

const key = "arkado-study:bookmarks";
let cached: Bookmark[] | undefined;
const listeners = new Set<() => void>();
function refresh(event?: StorageEvent | PageTransitionEvent) {
  if (event && "key" in event && event.key && event.key !== key) return;
  cached = bookmarks(readLocal("bookmarks", []));
  listeners.forEach((fn) => fn());
}
export function subscribe(fn: () => void) {
  if (!listeners.size) {
    cached = undefined;
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    }
  };
}
export function savedKits() {
  return (cached ??= bookmarks(readLocal("bookmarks", [])));
}
export function changeBookmark(kit: Bookmark, save: boolean) {
  try {
    const current = bookmarks(JSON.parse(localStorage.getItem(key) ?? "[]"));
    const next = current.filter((b) => b.id !== kit.id);
    if (save && next.length >= maximumSaved) return "full";
    if (save) {
      const entry = bookmarks([kit])[0];
      if (!entry) return "error";
      next.unshift(entry);
    }
    if (next.length) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
    refresh();
    return "ok";
  } catch {
    return "error";
  }
}
