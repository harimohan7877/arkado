// Offline only. Run: node_modules/.bin/vite-node scripts/catalog-health.ts [saved-sitemap.xml] [public-catalog.json] [--baseline=previous-public.json.gz]
// Compare two FULL snapshots. Use "-" to skip the sitemap argument. No checkpoint is overwritten.
// With a baseline, standalone checks only cover changed, added and ambiguous rows.
// Uniqueness, local file presence, exam coverage, campaign and sitemap checks always use all rows.
import {catalogDelta} from "./catalog-delta";
import {existsSync, readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {examSamples} from "../lib/exam-samples";
import {publicSample, practiceForExam} from "../lib/practice-links";
import {mockOrigin, publicMockPath} from "../lib/free-mocks/library";
import legacy from "../data/checked-legacy-practice.json";
import {kitMetadata} from "../lib/kit-metadata";
import {structuredName} from "../lib/structured-name";
import {campaignLink} from "../lib/campaigns";
import files from "../data/r2-practice.json";
import type {StudyKit} from "../lib/store-types";

function catalog(path: string): StudyKit[] {
  const data = readFileSync(path);
  const rows = JSON.parse((path.endsWith(".gz") ? gunzipSync(data) : data).toString());
  if (!Array.isArray(rows) || !rows.length) throw Error("Expected a non-empty public catalog");
  return rows;
}
const args = process.argv.slice(2);
const baseline = args.find(arg=>arg.startsWith("--baseline="));
const [xml, source] = args.filter(arg=>!arg.startsWith("--baseline="));
const kits = catalog(source || "data/public-kits.json.gz");
const delta = baseline ? catalogDelta(catalog(baseline.slice("--baseline=".length)), kits) : undefined;
const exams = new Map<string,StudyKit[]>();
const issues: Record<string,string[]> = {};
function flag(reason:string,id:string) { (issues[reason] ??= []).push(id); }
const seen = new Map<string,string>();
function check(field:string,value:string,id:string) {
  const key = field + ":" + value?.trim().normalize().toLowerCase();
  if (!value?.trim()) flag("missing_"+field,id);
  else if (seen.has(key)) flag("duplicate_"+field,seen.get(key)+" / "+id);
  else seen.set(key,id);
}
// Inspect paths locally. No HEAD requests, redirects, paid URLs or production settings.
function validCover(value:string) {
  if (typeof value !== "string") return false;
  if (value.startsWith("/")) {
    return /^\/[a-z0-9_./-]+$/i.test(value) && !value.includes("..") &&
      !value.startsWith("//") && !value.endsWith("/") && existsSync("public"+value);
  }
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && u.pathname !== "/";
  } catch { return false; }
}
function staleQuantity(slug:string,title:string) {
  const mock = slug.match(/-(\d+)-full-mock-tests-bundle$/i);
  const count = mock ?? slug.match(/-(\d+)-mcq-book$/i);
  if (!count) return false;
  const stated = title.match(mock
    ? /\b(\d[\d,]*)\s+full[- ](?:length |pattern-based )?mock tests?\b/i
    : /\b(\d[\d,]*)\s+(?:solved )?mcqs?\b/i);
  return !!stated && Number(stated[1].replaceAll(",","")) !== Number(count[1]);
}
const paths = new Set<string>();
for(const kit of kits) {
  const id = String(kit.id ?? "");
  const exam = String(kit.exam_id ?? "");
  check("id",id,id);
  check("slug",kit.slug,id);
  if (!exam) flag("missing_exam",id);
  // Disk contents can change without a catalog edit.
  if (typeof kit.cover_image==="string" && kit.cover_image.startsWith("/") && !validCover(kit.cover_image))
    flag("check_cover_path",id);
  const inspect = !delta?.unchanged.has(id);
  if (inspect) {
    if (!kit.cover_image) flag("missing_cover",id);
    else if (!String(kit.cover_image).startsWith("/") && !validCover(kit.cover_image)) flag("check_cover_path",id);
    if (kit.slug && !/^[a-z0-9_-]+$/i.test(kit.slug)) flag("check_slug_path",id);
    if (!Number.isFinite(kit.price) || kit.price<=0) flag("check_price",id);
    else if (kit.original_price>0) {
      if (kit.original_price<kit.price) flag("price_above_list",id);
      else if (Number.isFinite(kit.discount_percent) &&
        Math.abs((1-kit.price/kit.original_price)*100-kit.discount_percent)>0.500001)
        flag("check_discount",id);
    }
    if (kit.sample_pdf_url && !publicSample(kit)) flag("sample_excluded_from_exam",id);
    if (kit.demo_html_mock_enabled && !publicMockPath(kit.demo_html_mock_url)) flag("check_demo_path",id);
  }
  if (!kit.title?.trim()) { flag("missing_title",id); continue; }
  // A legacy slug may remain canonical for SEO. Flag for review, never rename it.
  if (inspect && kit.slug && staleQuantity(kit.slug,kit.title)) flag("legacy_quantity_slug",id);
  const meta=kitMetadata(kit);
  check("seo_title",meta.title,id);
  check("description",meta.description,id);
  check("product_name",structuredName(kit.title.length>150?meta.title:kit.title),id);
  if(!kit.is_active) continue;
  paths.add("/course/"+kit.slug);
  if(!exams.has(exam)) exams.set(exam,[]);
  exams.get(exam)!.push(kit);
}
let previews=0;
const indexed=new Set(files.map(f=>f.file));
const cbts=new Map<string,string[]>();
for(const row of files) {
  check("cbt",row.file,row.file);
  if(!publicMockPath(mockOrigin+"/mock-tests/"+row.file)) flag("check_indexed_path",row.file);
  for(const exam of row.exams) {
    if(!cbts.has(exam)) cbts.set(exam,[]);
    cbts.get(exam)!.push(row.file);
  }
}
const campaigns=[];
const resourceReview=[];
for(const [exam,rows] of exams) {
  const samples=examSamples(exam,rows);
  previews+=samples.length;
  if(!samples.length) flag("check_sample",exam);
  const tests=cbts.get(exam)??[];
  if(!tests.length) flag("check_r2_mapping",exam);
  if(tests.length>1) flag("multiple_papers",exam);
  if (!samples.length || !tests.length) {
    const alternatives = legacy.filter(entry=>entry.exams.includes(exam)).map(entry=>entry.href);
    const local = practiceForExam(exam);
    if(local) alternatives.push(local);
    // These are candidates only. Paper-specific settings and actual file contents are not in this snapshot.
    resourceReview.push({exam, example:rows[0].title, kitIds:rows.map(row=>row.id),
      sampleCount:samples.length, indexedTests:tests, alternatives,
      configuredDemoCount:rows.filter(row=>row.demo_html_mock_enabled && publicMockPath(row.demo_html_mock_url)).length});
  }
  for(const file of tests) campaigns.push({exam,file,link:campaignLink("/mock-tests/"+file,"youtube","cbt_"+exam,indexed)});
}
const sitemap=xml==="-" ? undefined : xml;
if(sitemap) {
  const locations = [...readFileSync(sitemap,"utf8").matchAll(/<loc>([^<]*)<\/loc>/g)];
  if(!locations.length) throw Error("No URLs in sitemap");
  const urls:URL[]=[];
  for(const [index,match] of locations.entries()) {
    let url:URL;
    try { url=new URL(match[1]); }
    catch { flag("invalid_sitemap_url",String(index+1)); continue; }
    urls.push(url);
    check("url",url.href,url.pathname);
    if(url.origin!=="https://www.arkado.store" || url.search || url.hash) flag("unexpected_url",String(index+1));
  }
  const live=new Set(urls.map(u=>u.pathname).filter(p=>p.startsWith("/course/")));
  for(const p of paths) if(!live.has(p)) flag("snapshot_only",p);
  for(const p of live) if(!paths.has(p)) flag("sitemap_only",p);
}
const errors = new Set(["missing_id","duplicate_id","missing_slug","duplicate_slug","missing_title",
  "missing_exam","check_price","duplicate_cbt","duplicate_url","invalid_sitemap_url","check_indexed_path"]);
const severity=Object.fromEntries(Object.keys(issues).map(reason=>[reason,errors.has(reason)?"error":"review"]));
console.log(JSON.stringify({kits:kits.length,exams:exams.size,previews,cbts:indexed.size,
  delta:delta?.summary, standaloneChecks:delta?"changed, added and ambiguous rows":"all rows",
  sitemapChecked:!!sitemap, severity, resourceReview,
  counts:Object.fromEntries(Object.entries(issues).map(([k,v])=>[k,v.length])),issues,campaigns},null,2));
