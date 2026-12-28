import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { savedKits } from "@/lib/catalog-snapshot";
import { r2Practice } from "@/lib/free-mocks/r2-index";
import { practiceLaunch } from "@/lib/free-mocks/library";
import { addScorecard, scorecardKits } from "@/lib/free-mocks/scorecard";
import { getWhatsAppCommunity } from "@/lib/public-social-links";

const invite = "https://chat.whatsapp.com/ExampleInvite123456789";
const entry = r2Practice[0];
const template = '<head></head><dialog id="resultDialog"><button id="btnReview">Review</button></dialog>';
it("keeps group invites separate from support, channels and external sites",()=>{
  expect(getWhatsAppCommunity(invite+"?mode=ac_t")).toBe(invite);
  for (const s of ["","https://wa.me/123","https://chat.whatsapp.com.example.org/ExampleInvite123",
    "https://chat.whatsapp.com@other.org/ExampleInvite123","http://chat.whatsapp.com/ExampleInvite123"])
    expect(getWhatsAppCommunity(s)).toBeUndefined();
});
it("uses only active matching paid kits and respects explicit paper overrides",async()=>{
  const kits = await savedKits();
  const kit = kits.find(k=>String(k.exam_id)===entry.exams[0])!;
  const rows=[kit,{...kit,price:0,slug:"free"},{...kit,is_active:false,slug:"inactive"},
    {...kit,cbt_paper_code:"mains",slug:"mains"},{...kit,exam_id:"unrelated",slug:"different"},kit];
  expect(scorecardKits(entry,rows,undefined).map(k=>k.slug)).toEqual([kit.slug]);
  const override = {["exam:"+entry.exams[0]+":mains"]:{href:entry.href,title:"Mains",language:"en" as const}};
  expect(scorecardKits(entry,rows,override).map(k=>k.slug)).toEqual(["mains"]);
  const html=addScorecard(template,entry,rows,{});
  expect(html).not.toContain("whatsapp.com");
  expect(html).not.toContain("drive.google.com");
  expect(addScorecard(html,entry,rows,{})).toBe(html);
  expect(addScorecard("unknown template",entry,rows,{})).toBe("unknown template");
  expect(practiceLaunch("/mock-tests/local.html")).toBe("/mock-tests/local.html");
});
it("matches every indexed R2 result to the correct catalog records",async()=>{
  const kits=await savedKits();
  let overhead=0;
  for(const demo of r2Practice){
    const path=practiceLaunch(demo.href);
    expect(path).toMatch(/^\/mock-tests\/[\w-]+\.html$/);
    const source=process.env.ARKADO_TEST_CBT_DIR ?
      await readFile(process.env.ARKADO_TEST_CBT_DIR+"/"+path.split("/").pop(),"utf8") : template;
    const html=addScorecard(source,demo,kits,{social:{whatsapp_community_url:invite}});
    const panel=html.split('id="arkado-next"')[1]?.split("</dialog>")[0];
    expect(panel,demo.title).toContain(invite);
    const links=[...panel.matchAll(/href="\/course\/([^"]+)"/g)].map(m=>m[1]);
    const expected=kits.filter(k=>demo.exams.includes(String(k.exam_id)) && !k.cbt_paper_code && k.price>0 && k.is_active);
    expect(links.length,demo.title).toBeGreaterThan(0);
    expect(links.sort()).toEqual([...new Set(expected.map(k=>k.slug))].sort());
    overhead+=Buffer.byteLength(html)-Buffer.byteLength(source);
  }
  console.log("R2 scorecards",r2Practice.length,"average extra HTML bytes",Math.round(overhead/r2Practice.length));
},30000);

it("carries only allowed CBT campaign tags to paid links and respects privacy signals",async()=>{
  const {runInNewContext}=await import("node:vm");
  const {tagResultLinks}=await import("@/lib/free-mocks/scorecard");
  function run(hash:string,navigator={}) {
    const a={search:""};
    const document={querySelectorAll:(selector:string)=>selector==='#arkado-next a[href^="/course/"]'?[a]:[]};
    runInNewContext(tagResultLinks,{location:{hash},navigator,URLSearchParams,document});
    return a.search;
  }
  const tag="#utm_source=youtube&utm_campaign=video_1&phone=000";
  expect(run(tag)).toBe("utm_source=youtube&utm_medium=social&utm_campaign=video_1");
  expect(run(tag,{doNotTrack:"1"})).toBe("");
  expect(run(tag,{globalPrivacyControl:true})).toBe("");
  expect(run("#utm_source=youtube&utm_campaign=a%40b.com")).toBe("");
});
