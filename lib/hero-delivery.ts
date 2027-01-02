import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { DEFAULT_READY_HERO_IDS } from "@/lib/hero-rotation";

/**
 * Server-only helper that fetches ONLY the IDs of active kits whose
 * `drive_url` is populated (never selects or exposes raw `drive_url`).
 *
 * Cached once per day (86400s) so homepage visits cause zero extra DB load.
 */
const readReadyIdsCached = unstable_cache(
  async (): Promise<string[]> => {
    const { data, error } = await supabaseAdmin
      .from("marketplace_products")
      .select("id")
      .eq("is_active", true)
      .not("drive_url", "is", null)
      .neq("drive_url", "")
      .neq("drive_url", "https://drive.google.com")
      .neq("drive_url", "https://drive.google.com/")
      .abortSignal(AbortSignal.timeout(6000))
      .retry(false);
    if (error || !Array.isArray(data) || !data.length) {
      return [...DEFAULT_READY_HERO_IDS];
    }
    return data.map((row) => String(row.id)).filter(Boolean);
  },
  ["arkado-hero-ready-ids-v1"],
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
