import { afterEach, expect, it, vi } from "vitest";
import { landingTag } from "@/lib/campaign-tag";
import { campaignLink, paidBySource } from "@/lib/campaigns";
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
