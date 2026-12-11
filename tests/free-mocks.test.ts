import { describe, expect, it } from "vitest";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { scoreFreeMock } from "@/lib/free-mocks/scoring";
import { listKitDemos, publicMockPath, reviewedKitMockPath } from "@/lib/free-mocks/library";
import { getOrderedSectionKeys, getSectionVisibility } from "@/lib/default-settings";
import { getSocialProfile, getWhatsAppChannel } from "@/lib/public-social-links";
import { deliveryFaq, withCurrentDeliveryCopy } from "@/lib/storefront-copy";
import type { Settings } from "@/lib/store-types";
import courses from "@/data/courses.json";

describe("free mock tests", () => {
  it("only displays Hot Deals for active discounts without overriding a hidden shelf", () => {
    const inactive = { homepage: { festival_offer: { enabled: false, discount_percent: 20 } } };
    const active = { homepage: { festival_offer: { enabled: true, discount_percent: 20, sale_ends_at: "" } } };
    const hidden = { homepage: { ...active.homepage, sections: { hot_deals: { enabled: false } } } };
    expect(getSectionVisibility(inactive, "hot_deals").isVisible).toBe(false);
    expect(getSectionVisibility(active, "hot_deals").isVisible).toBe(true);
    expect(getSectionVisibility(hidden, "hot_deals").isVisible).toBe(false);
  });

  it("rejects generic social pages and keeps the updates channel separate from support chat", () => {
    expect(getSocialProfile("https://instagram.com/", "instagram.com")).toBeUndefined();
    expect(getSocialProfile("https://www.facebook.com/example", "facebook.com")).toBe("https://www.facebook.com/example");
    expect(getWhatsAppChannel("https://wa.me/1234")).toBeUndefined();
    expect(getWhatsAppChannel("https://www.whatsapp.com/channel/TestChannel")).toBe("https://www.whatsapp.com/channel/TestChannel");
  });

  it("replaces old fulfillment defaults while preserving custom FAQ copy", () => {
    const custom = { question: "Which kit should I buy?", answer: "Check the exam page." };
    const settings: Settings = {
      site_name: "Arkado", site_tagline: "", currency: "INR", whatsapp_support_number: "", updated_at: "",
      homepage: { faqs: [
        { ...deliveryFaq, answer: "After UPI payment, enter the 12-digit UTR. We'll send instant access to your WhatsApp or Gmail within 5-15 minutes." },
        custom,
      ] },
      course_page: { guarantees: ["Instant WhatsApp or Gmail Delivery"] },
    };
    const result = withCurrentDeliveryCopy(settings);
    expect(result.homepage?.faqs).toEqual([deliveryFaq, custom]);
    expect(result.course_page?.guarantees).toEqual(["Order files sent by email"]);
  });

  it("pairs a reviewed subject demo with the matching kit only", () => {
    const maths = courses.find(({ id }) => id === "ssc-cgl-maths-1000-mcq-book")!;
    expect(reviewedKitMockPath(maths)).toBe("/mock-tests/ssc-cgl-maths-demo-test.html");
    expect(reviewedKitMockPath({ ...maths, demo_html_mock_enabled: false })).toBeNull();
    expect(reviewedKitMockPath({ ...maths, id: "different-kit" })).toBeNull();
    expect(reviewedKitMockPath({ ...maths, demo_html_mock_url: "/mock-tests/changed.html" })).toBeNull();
  });

  it("accepts exact reviewed preview URLs for kits outside the checked-in examples", () => {
    const course = {
      id: "new-kit",
      demo_html_mock_enabled: true,
      demo_html_mock_url: "/mock-tests/new-kit.html",
      verified_demo_html_mock_url: "/mock-tests/new-kit.html",
    };
    expect(reviewedKitMockPath(course)).toBe("/mock-tests/new-kit.html");
    expect(reviewedKitMockPath({ ...course, demo_html_mock_url: "/mock-tests/replacement.html" })).toBeNull();
  });

  it("moves categories after the hero for the old default while respecting custom order", () => {
    const legacy = ["hero", "trust_strip", "featured_bundles", "promo_banner", "categories", "all_products", "hot_deals", "new_arrivals", "faq"];
    expect(getOrderedSectionKeys({ homepage: { section_order: legacy } }).slice(0, 2)).toEqual(["hero", "categories"]);
    expect(getOrderedSectionKeys({ homepage: { section_order: ["featured_bundles", "hero"] } }).slice(0, 2)).toEqual(["featured_bundles", "hero"]);
  });

  it("links the practice results to active kits or matching search results", () => {
    for (const { catalogue } of FREE_MOCKS) {
      const url = new URL(catalogue, "https://www.arkado.store");
      const query = url.searchParams.get("q")?.toLowerCase();
      expect(courses.some((course) => course.is_active !== false && (
        query ? course.title.toLowerCase().includes(query) : url.pathname === `/course/${course.slug}`
      ))).toBe(true);
    }
  });

  it("accepts Arkado demo paths and normalizes legacy demo URLs", () => {
    expect(publicMockPath("https://arkado.store/mock-tests/one.html")).toBe("/mock-tests/one.html");
    expect(publicMockPath("https://juhffafyorfjtahscups.supabase.co/storage/v1/object/public/arkado-uploads/mock-tests/one.html")).toBe("/mock-tests/one.html");
    expect(publicMockPath("//outside.example/mock-tests/one.html")).toBeNull();
    expect(publicMockPath("/mock-tests/../private.html")).toBeNull();
    expect(publicMockPath("https://drive.google.com/file/d/1/view")).toBeNull();
  });

  it("supports 600+ kit associations, preserving intentional shared previews", () => {
    const kits = Array.from({ length: 620 }, (_, i) => ({
      slug: `kit-${i}`,
      title: `Kit ${i}`,
      demo_html_mock_enabled: true,
      demo_html_mock_url: "/mock-tests/shared.html",
    }));
    const disabled = { ...kits[0], slug: "disabled", is_active: false };
    const unique = listKitDemos([...kits, kits[0], disabled]);
    expect(unique).toHaveLength(620);
    expect(new Set(unique.map(({ href }) => href)).size).toBe(1);
  });

  it.each(FREE_MOCKS)("provides an answer key and 20 distinct questions for $name", (mock) => {
    expect(mock.questions).toHaveLength(20);
    expect(new Set(mock.questions.map(({ prompt }) => prompt)).size).toBe(20);
    for (const { options, answer, explanation } of mock.questions) {
      expect(new Set(options).size).toBe(4);
      expect(options[answer]).toBeTruthy();
      expect(explanation).toBeTruthy();
    }
    const allCorrect = Object.fromEntries(mock.questions.map(({ answer }, index) => [index, answer]));
    expect(scoreFreeMock(mock, allCorrect)).toEqual({
      correct: 20,
      incorrect: 0,
      unanswered: 0,
      score: mock.correctUnits * 20 / 12,
      maximum: mock.correctUnits * 20 / 12,
    });
  });

  it.each(FREE_MOCKS)("scores wrong and skipped answers separately for $name", (mock) => {
    const [first, second] = mock.questions;
    const result = scoreFreeMock(mock, { 0: first.answer, 1: (second.answer + 1) % 4 });
    expect(result).toMatchObject({ correct: 1, incorrect: 1, unanswered: 18 });
    expect(result.score).toBe((mock.correctUnits - mock.penaltyUnits) / 12);
    expect(scoreFreeMock(mock, {}).score).toBe(0);
  });
});
