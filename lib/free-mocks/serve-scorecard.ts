import { savedKits } from "../catalog-snapshot";
import { readStorefrontSettings } from "../store-data";
import type { Settings } from "../store-types";
import { r2Practice } from "./r2-index";
import { addScorecard } from "./scorecard";
import { practiceLaunch } from "./library";

const files = new Map(r2Practice.map(entry=>[practiceLaunch(entry.href),entry]));

export async function serveScorecard(path:string) {
  const entry = files.get(path);
  if (!entry) return;
  // Only indexed R2 objects. No catalog query, storage fallback or student data.
  const source = fetch(entry.href,{next:{revalidate:3600},redirect:"error",signal:AbortSignal.timeout(6000)})
    .then(r=>r.ok && r.headers.get("content-type")?.includes("text/html") ? r.text() : null)
    .catch(()=>null);
  const [html,kits,settings] = await Promise.all([
    source, savedKits().catch(()=>[]), readStorefrontSettings<Partial<Settings>>({}).catch(()=>({})),
  ]);
  if (!html) return Response.redirect(entry.href,302);
  const content = addScorecard(html,entry,kits,settings);
  return new Response(content,{headers:{
    "Content-Type":"text/html; charset=utf-8",
    "Cache-Control":"public, max-age=60, s-maxage=300, stale-while-revalidate=300",
    "X-Robots-Tag":"noindex, follow",
    "Referrer-Policy":"no-referrer",
    // Keep R2 scripts isolated from the store's cookies, storage and APIs.
    "Content-Security-Policy":"sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/; style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  }});
}
