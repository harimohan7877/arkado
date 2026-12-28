import { kitLabel } from "../kit-label";
import { getWhatsAppChannel, getWhatsAppCommunity } from "../public-social-links";
import type { Settings, StudyKit } from "../store-types";
import { practiceLaunch } from "./library";
import { isPaperCbtKey, paperCbtKey, parsePaperCbt } from "./papers";

type Entry = {href:string; title:string; exams:string[]};
type Options = Pick<Settings, "social" | "paper_cbts">;
type Kit = Pick<StudyKit, "id" | "title" | "slug" | "is_active" | "exam_id" | "price" | "cbt_paper_code">;

export function scorecardKits(entry:Entry, kits:Kit[], registry:Options["paper_cbts"]) {
  const configured = Object.entries(registry ?? {}).filter(([key, raw]) =>
    isPaperCbtKey(key) && practiceLaunch(parsePaperCbt(raw)?.href ?? "") === practiceLaunch(entry.href)
  ).map(([key])=>key);
  const keys = new Set(configured.length ? configured : entry.exams.map(id=>paperCbtKey(id)));
  const selected = new Map<string,Kit>();
  for (const kit of kits) {
    const key = paperCbtKey(kit.exam_id,kit.cbt_paper_code);
    if (!key || !keys.has(key) || !kit.is_active || !(kit.price>0) || !/^[a-z0-9_-]+$/i.test(kit.slug || "")) continue;
    if (!selected.has(kit.slug)) selected.set(kit.slug,kit);
  }
  // Keep one full mock first, without inferring quantities from historical slugs.
  const rank = (kit:Kit)=> /mock test|मॉक टेस्ट/i.test(kit.title) ? 0 : 1;
  return [...selected.values()].sort((a,b)=>rank(a)-rank(b));
}

function escapeText(text:string) {
  return text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}

// Runs inside the existing sandbox. No cookies, pixel, storage or requests.
// Never copy arbitrary hashes, question data or campaign codes to WhatsApp.
export const tagResultLinks = `(function(){
  if(navigator.globalPrivacyControl || navigator.doNotTrack==="1") return;
  const params=new URLSearchParams(location.hash.slice(1));
  const source=params.get("utm_source"), code=params.get("utm_campaign");
  if(!["instagram","youtube","facebook","whatsapp"].includes(source)||!code||!/^[a-z0-9_-]{1,64}$/i.test(code)) return;
  const tag=new URLSearchParams({utm_source:source,utm_medium:"social",utm_campaign:code});
  document.querySelectorAll('#arkado-next a[href^="/course/"]').forEach(a=>a.search=tag.toString());
})();`;

export function addScorecard(html:string,entry:Entry,kits:Kit[],settings:Options) {
  const marker = /<button\b[^>]*\bid="btnReview"[^>]*>[^<]*<\/button>/;
  if (!marker.test(html) || html.includes('id="arkado-next"')) return html;
  const paid = scorecardKits(entry,kits,settings.paper_cbts);
  const community = getWhatsAppCommunity(settings.social?.whatsapp_community_url);
  const whatsapp = community || getWhatsAppChannel(settings.social?.whatsapp_channel_url);
  if (!paid.length && !whatsapp) return html;
  const links = paid.map(kit => {
    const label = entry.exams.length > 1 ? kit.title : kitLabel(kit.title);
    return `<a href="/course/${kit.slug}" target="_blank" rel="noopener noreferrer">${escapeText(label)} <span aria-hidden="true">↗</span></a>`;
  });
  const extra = links.length > 3 ? `<details><summary>Show ${links.length-3} more kits</summary>${links.slice(3).join("")}</details>` : "";
  const block = `<section id="arkado-next">
    ${links.length ? `<h3>Paid study kits · ${escapeText(entry.title)}</h3><p>Open a kit for details and current pricing.</p>${links.slice(0,3).join("")}${extra}` : ""}
    ${whatsapp ? `<a class="ark-join" href="${escapeText(whatsapp)}" target="_blank" rel="noopener noreferrer">${community?"Join WhatsApp Community":"Follow WhatsApp exam updates"} ↗</a>` : ""}
  </section><script>${tagResultLinks}</script>`;
  return html.replace("</head>",`<style>
  #arkado-next{margin-top:16px;border-top:1px solid #ded9d3;padding-top:14px;text-align:left;overflow-wrap:anywhere}
  #arkado-next h3{font-size:16px;line-height:1.4;color:#292524;margin:0}
  #arkado-next p{font-size:13px;color:#57534e;margin:4px 0 10px}
  #arkado-next a,#arkado-next summary{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:10px 12px;border-radius:10px;font-size:14px;line-height:1.4;font-weight:600;color:#863807;background:#fff7ed;text-decoration:none;margin-top:6px;cursor:pointer}
  #arkado-next summary{background:white;text-decoration:underline}
  #arkado-next a.ark-join{background:#065f46;color:white;justify-content:center;margin-top:12px}
  #arkado-next a:hover,#arkado-next a:focus-visible{outline:2px solid #b45309}
  </style></head>`).replace(marker,button=>button+block);
}
