import { prefixInitial } from "@/lib/discovery";
import { randomUUID } from "node:crypto";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { isR2Configured, r2Get, r2Upload } from "./r2";

// A fixed set of public keys. Only the server reads these objects. A new
// generation on admin writes prevents an older in-flight refresh being served.
const generation = unstable_cache(async () => randomUUID(), ["arkado-prefix-generation-v1"], {
  tags: ["arkado-search-prefix"],
  revalidate: 3600,
});
export async function prefixCache(letter: string) {
  if (!prefixInitial.test(letter) || !isR2Configured()) return;
  try {
    const key = "search/v1/" + letter + ".json";
    const version = await generation();
    const bytes = await r2Get(key, AbortSignal.timeout(200));
    if (bytes && bytes.length < 128000) {
      const entry = JSON.parse(bytes.toString());
      if (entry.version === version && entry.until > Date.now() && entry.data?.prefixes)
        return { hit: entry.data };
    }
    return {
      publish(data: unknown) {
        const body = Buffer.from(JSON.stringify({ version, until: Date.now() + 120000, data }));
        if (body.length < 128000)
          after(async () => {
            await r2Upload(key, body, "application/json");
          });
      },
    };
  } catch {
    return;
  }
}
