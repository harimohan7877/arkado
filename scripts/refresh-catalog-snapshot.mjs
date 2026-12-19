// Usage: node scripts/refresh-catalog-snapshot.mjs <reviewed active kit count>
import { packCatalog } from "./pack-public-catalog.mjs";

const expected = Number(process.argv[2]);
if (!Number.isSafeInteger(expected) || expected < 1)
  throw Error("Supply the reviewed active count");
const site = process.env.SITE_URL || "https://www.arkado.store";
const response = await fetch(new URL("/api/courses", site), { signal: AbortSignal.timeout(30000) });
if (!response.ok || response.headers.get("x-arkado-catalog") !== "primary")
  throw Error("Live primary catalog unavailable. Keeping the reviewed snapshot.");
packCatalog(await response.json(), expected);
console.log("Updated data/public-kits.json.gz with", expected, "active kits.");
