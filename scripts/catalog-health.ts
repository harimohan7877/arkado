// Offline only. Run: node_modules/.bin/vite-node scripts/catalog-health.ts [saved-sitemap.xml] [public-catalog.json]
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {examSamples} from "../lib/exam-samples";
import {kitMetadata} from "../lib/kit-metadata";
import {structuredName} from "../lib/structured-name";
import {campaignLink} from "../lib/campaigns";
import files from "../data/r2-practice.json";
import type {StudyKit} from "../lib/store-types";

const kits:StudyKit[] = JSON.parse(process.argv[3] ? readFileSync(process.argv[3],"utf8") : gunzipSync(readFileSync("data/public-kits.json.gz")).toString());
if (!Array.isArray(kits) || !kits.length) throw Error("Expected a non-empty public catalog");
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
const paths = new Set<string>();
for(const kit of kits) {
  const id = String(kit.id ?? "");
  const exam = String(kit.exam_id ?? "");
  check("id",id,id);
  check("slug",kit.slug,id);
  if (!exam) flag("missing_exam",id);
  if (!kit.cover_image) flag("missing_cover",id);
  if (!(kit.price>0)) flag("check_price",id);
  if (!kit.title?.trim()) { flag("missing_title",id); continue; }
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
  for(const exam of row.exams) {
    if(!cbts.has(exam)) cbts.set(exam,[]);
    cbts.get(exam)!.push(row.file);
  }
}
const campaigns=[];
for(const [exam,rows] of exams) {
  const samples=examSamples(exam,rows);
  previews+=samples.length;
  if(!samples.length) flag("check_sample",exam);
  const tests=cbts.get(exam)??[];
  if(!tests.length) flag("check_r2_mapping",exam);
  if(tests.length>1) flag("multiple_papers",exam);
  for(const file of tests) campaigns.push({exam,file,link:campaignLink("/mock-tests/"+file,"youtube","cbt_"+exam,indexed)});
}
const sitemap=process.argv[2];
if(sitemap) {
  const urls = [...readFileSync(sitemap,"utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]));
  if(!urls.length) throw Error("No URLs in sitemap");
  for(const url of urls) {
    check("url",url.href,url.pathname);
    if(url.origin!=="https://www.arkado.store" || url.search || url.hash) flag("unexpected_url",url.href);
  }
  const live=new Set(urls.map(u=>u.pathname).filter(p=>p.startsWith("/course/")));
  for(const p of paths) if(!live.has(p)) flag("snapshot_only",p);
  for(const p of live) if(!paths.has(p)) flag("sitemap_only",p);
}
console.log(JSON.stringify({kits:kits.length,exams:exams.size,previews,cbts:indexed.size,
  counts:Object.fromEntries(Object.entries(issues).map(([k,v])=>[k,v.length])),issues,campaigns},null,2));
