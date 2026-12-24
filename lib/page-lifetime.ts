import { unstable_cache } from "next/cache";

// Next takes the lowest nested revalidation interval while rendering ISR.
// One shared marker, no catalog query or per-product cache key.
export async function capPageLifetime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds >= 604800) return;
  await unstable_cache(async () => true, ["arkado-short-page-lifetime"], {
    revalidate: Math.max(1, Math.floor(seconds)),
  })().catch((error: unknown) => {
    // Standalone reads outside a Next request have no ISR cache.
    if (!(error instanceof Error && error.message.includes("incrementalCache missing"))) throw error;
  });
}
