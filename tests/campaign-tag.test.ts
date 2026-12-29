import { afterEach, expect, it, vi } from "vitest";
import { landingTag } from "@/lib/campaign-tag";
import { campaignLink, campaignSales, paidBySource } from "@/lib/campaigns";
import { getSessionId, getUtmSource, getVisitorId } from "@/lib/visitor-id";

afterEach(() => vi.unstubAllGlobals());

it("separates campaigns only for unique confirmed purchases", () => {
  const order = {order_id:"a", payment_status:"paid", amount:59, utm_source:"ig:Reel1"};
  const rows = [order, order, {...order,order_id:"b",utm_source:"instagram"},
    {...order,order_id:"c",payment_status:"pending"}];
  expect(paidBySource(rows)).toEqual([["instagram",{count:2,amount:118}]]);
  expect(paidBySource(rows,true)).toEqual([["instagram · Reel1",{count:1,amount:59}],["instagram",{count:1,amount:59}]]);
});

it("limits tags to approved channels and campaign codes", () => {
  expect(landingTag("?utm_source=FB&utm_campaign=abc-12")).toBe("facebook:abc-12");
  expect(landingTag("?utm_source=YouTube&utm_campaign=x@example.com")).toBe("youtube");
  expect(landingTag("?utm_source=x@example.com")).toBe("other");
  expect(landingTag("?utm_campaign=abc")).toBe("");
});

it("keeps the first tag until opt-out and respects privacy signals at checkout", () => {
  const store = new Map<string,string>();
  vi.stubGlobal("sessionStorage",{ getItem:store.get.bind(store),setItem:store.set.bind(store),removeItem:store.delete.bind(store) });
  vi.stubGlobal("navigator",{});
  vi.stubGlobal("window",{location:{search:"?utm_source=yt&utm_campaign=exam_1"}});
  expect(getUtmSource()).toBe("youtube:exam_1");
  window.location.search = "?utm_source=ig";
  expect(getUtmSource()).toBe("youtube:exam_1");
  for (const signal of [{globalPrivacyControl:true},{doNotTrack:"1"}]) {
    vi.stubGlobal("navigator",signal);
    expect(getUtmSource()).toBe("");
    expect(store.size).toBe(0);
    expect(getVisitorId()).toBe("anon");
    expect(getSessionId()).toBe("anon");
  }
});

it("allows a direct free PDF link only on exam pages", () => {
  expect(campaignLink("/exams/ssc-cgl#free-pdfs","instagram","pdf")).toMatch(/utm_campaign=pdf#free-pdfs$/);
  expect(campaignLink("/course/x#free-pdfs","instagram","pdf")).not.toContain("#");
});

it("only generates direct CBT links for indexed paths and keeps tags out of the cache key", () => {
  const files = new Set(["abc.html"]);
  const link = campaignLink("/mock-tests/abc.html","youtube","video_1",files);
  expect(link).toBe("https://www.arkado.store/mock-tests/abc.html#utm_source=youtube&utm_medium=social&utm_campaign=video_1");
  expect(campaignLink("/mock-tests/other.html","youtube","video_1",files)).toBe("");
  expect(campaignLink("https://other.org/mock-tests/abc.html","facebook","x",files)).toBe("");
});

it("reports campaign coverage across unique paid orders without exposing buyers", () => {
  const row = {order_id:"a", amount:59, utm_source:"ig:reel", payment_status:"paid", customer_name:"Private"};
  const report = campaignSales([row, row, {...row, order_id:"b", utm_source:"YT", amount:149},
    {...row,order_id:"c",utm_source:"other"}, {...row,order_id:"d",utm_source:""},
    {...row,order_id:"e",testArchived:true}, {...row,order_id:"f",payment_status:"pending"},
    {...row,order_id:"g",payment_status:"failed"}],true);
  expect(report).toMatchObject({paid:4,knownSource:2,withCampaign:1,gross:326});
  expect(report.rows[0]).toEqual(["youtube",{count:1,amount:149}]);
  expect(JSON.stringify(report)).not.toContain("Private");
});

it("filters by inclusive IST creation dates, including UTC timestamps without a zone", () => {
  const orders = ["2026-12-28 18:29:59", "2026-12-28 18:30:00", "2026-12-29T23:59:59+05:30",
    "2026-12-29T18:30:00Z", ""].map((created_at,i)=>({
      order_id:String(i), payment_status:"paid", amount:10+i, created_at,
    }));
  const day = "2026-12-29";
  expect(campaignSales(orders,false,day,day)).toMatchObject({paid:2,gross:23});
  expect(campaignSales(orders,false,day).paid).toBe(3);
  expect(campaignSales(orders,false,"",day).paid).toBe(3);
  expect(campaignSales(orders,false,day,"2026-12-28").paid).toBe(0);
  expect(campaignSales(orders).paid).toBe(5);
});

it("counts each kit once per paid order, including overlapping bundles, without inferring legacy lines", () => {
  const kit = {id:"kit-a",title:"Math",drive_url:"Private"};
  const other = {id:"kit-b",title:"English"};
  const bundle = {id:"bundle-x",title:"Private",bundle_items:[kit,other]};
  const order = {order_id:"one",payment_status:"paid",amount:89,items:[kit,bundle,bundle],
    created_at:"2026-12-29T03:00:00Z"};
  const legacy = {...order,order_id:"three",items:undefined,course_title:"Private"};
  const sales = campaignSales([order,order,
    {...order,order_id:"two",items:[other]},
    legacy,
    {...order,order_id:"four",items:[{id:"bundle-x",title:"Private"}]},
    {...order,order_id:"five",testArchived:true}, {...order,order_id:"six",payment_status:"pending"},
    {...order,order_id:"seven",created_at:"2026-12-30T00:00:00Z"}],false,"2026-12-29","2026-12-29");
  expect(sales).toMatchObject({paid:4,withKits:2,gross:356});
  expect(sales.bestSellers).toEqual([
    ["kit-b",{title:"English",orders:2,inBundles:1}],
    ["kit-a",{title:"Math",orders:1,inBundles:1}],
  ]);
  expect(JSON.stringify(sales)).not.toContain("Private");
});

it("caps the ranking and keeps distinct kit IDs with identical names separate", () => {
  const items = Array.from({length:11},(_,i)=>({id:String(i),title:"Math"}));
  const report = campaignSales([{order_id:"one",payment_status:"paid",amount:59,items}]);
  expect(report.bestSellers).toHaveLength(10);
  expect(report.withKits).toBe(1);
});
