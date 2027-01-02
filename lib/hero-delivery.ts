import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { DEFAULT_READY_HERO_IDS } from "@/lib/hero-rotation";

/**
 * Server-only helper that fetches ONLY the IDs of active kits whose
 * `drive_url` is populated (never selects or exposes raw `drive_url`).
 *
 * Paginates in 1,000-row chunks so Supabase PostgREST's default 1,000-row cap
 * never hides ready kits beyond row 1,000. Cached once per day (86400s) so
 * homepage & kit pages cause ~2 tiny ID-only queries per 24 hours total.
 */
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

const readReadyIdsCached = unstable_cache(
  async (): Promise<string[]> => {
    const ids: string[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error } = await supabaseAdmin
        .from("marketplace_products")
        .select("id")
        .eq("is_active", true)
        .not("drive_url", "is", null)
        .neq("drive_url", "")
        .neq("drive_url", "https://drive.google.com")
        .neq("drive_url", "https://drive.google.com/")
        .order("id", { ascending: true })
        .range(from, to)
        .abortSignal(AbortSignal.timeout(6000))
        .retry(false);
      if (error || !Array.isArray(data)) {
        return ids.length ? ids : [...DEFAULT_READY_HERO_IDS];
      }
      for (const row of data) {
        if (row?.id) ids.push(String(row.id));
      }
      if (data.length < PAGE_SIZE) break;
    }
    return ids.length ? ids : [...DEFAULT_READY_HERO_IDS];
  },
  ["arkado-hero-ready-ids-v2"],
  { revalidate: 86400, tags: ["arkado-hero-ready", "arkado-public-catalog"] }
);

export async function getHeroReadyIds(): Promise<Set<string>> {
  try {
    const ids = await readReadyIdsCached();
    return ids.length ? new Set(ids) : new Set(DEFAULT_READY_HERO_IDS);
  } catch {
    return new Set(DEFAULT_READY_HERO_IDS);
  }
}
