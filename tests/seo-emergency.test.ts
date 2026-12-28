import { describe, it, expect, vi } from "vitest";
import { structuredJson, structuredName } from "@/lib/structured-name";
import config from "../next.config";
import { capPageLifetime } from "@/lib/page-lifetime";
import { unstable_cache } from "next/cache";

vi.mock("next/cache", () => ({
  unstable_cache: vi.fn((read) => read),
}));

describe("public ISR and SEO", () => {
  it("limits timed sale HTML without adding a database read", async () => {
    await capPageLifetime(604800);
    expect(unstable_cache).not.toHaveBeenCalled();
    await capPageLifetime(63.7);
    expect(unstable_cache).toHaveBeenLastCalledWith(expect.any(Function), expect.any(Array), { revalidate: 63 });
    await capPageLifetime(-1);
    expect(unstable_cache).toHaveBeenLastCalledWith(expect.any(Function), expect.any(Array), { revalidate: 1 });
  });

  it("keeps Hindi clusters, exam and kit counts on long titles", () => {
    const title = "SSC GD " + "क्षेत्र ".repeat(40) + "1,000 MCQs";
    const short = structuredName(title);
    expect(short.length).toBeLessThanOrEqual(150);
    expect(short).toMatch(/^SSC GD (क्षेत्र )+… (क्षेत्र )+1,000 MCQs$/);
    expect(structuredName("a".repeat(150))).toHaveLength(150);
    expect(structuredName("📘".repeat(100))).not.toMatch(/[\ud800-\udfff]/u);
  });

  it("only trims nested names and keeps markup inside JSON", () => {
    const title = "</script>" + "x".repeat(200);
    const raw = structuredJson({ description: title, itemListElement: [{ name: title }] });
    expect(raw).not.toContain("</script>");
    expect(JSON.parse(raw).description).toBe(title);
    expect(JSON.parse(raw).itemListElement[0].name.length).toBeLessThanOrEqual(150);
  });

  it("maps only the six retired demos to the same exam", async () => {
    const rules = (await config.redirects!()).filter(r => r.source.startsWith("/mock-tests/"));
    expect(rules).toHaveLength(6);
    for (const r of rules) {
      expect(r.permanent).toBe(true);
      expect(r.destination).toBe("/mock-tests/ssc-" + (r.source.includes("-gd-") ? "gd" : "chsl") + "-20q-demo-cbt-simulator.html");
    }
  });
});

it("keeps compact product names distinct for the full offline kit inventory",async()=>{
  const {savedKits}=await import("@/lib/catalog-snapshot");
  const {kitMetadata}=await import("@/lib/kit-metadata");
  const kits=await savedKits();
  expect(kits.length).toBeGreaterThanOrEqual(4702);
  const names=kits.map(kit=>structuredName(kit.title.length>150 ? kitMetadata(kit).title : kit.title).normalize().toLowerCase());
  expect(new Set(names).size).toBe(kits.length);
  expect(Math.max(...names.map(n=>n.length))).toBeLessThanOrEqual(150);
});
