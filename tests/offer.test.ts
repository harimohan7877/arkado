import { expect, it } from "vitest";
import { getSalePct, finalItemPrice } from "@/lib/sale-pricing";
import {
  getSectionVisibility,
  isFestivalSaleLive,
  getBundleDiscountPercent,
} from "@/lib/default-settings";

const settings = (end: string, discount_percent = 20) => ({
  homepage: { festival_offer: { enabled: true, sale_ends_at: end, discount_percent } },
});

it("never activates a sale on missing settings, invalid expiry or an out-of-range discount", () => {
  for (const data of [undefined, {}, settings("invalid"), settings("", 91), settings("2025-01-01T00:00:00Z")]) {
    expect(getSalePct(data)).toBe(0);
    expect(getSectionVisibility(data, "hot_deals").isVisible).toBe(false);
  }
});

it("stops at the exact expiry and allows explicitly enabled undated offers", () => {
  const offer = { sale_ends_at: "2030-10-01T00:00:00+05:30" };
  const end = Date.parse(offer.sale_ends_at);
  expect(isFestivalSaleLive(offer, end - 1)).toBe(true);
  expect(isFestivalSaleLive(offer, end)).toBe(false);
  const pct = getSalePct(settings(""));
  expect(finalItemPrice({ id: "math", price: 99 }, pct)).toBe(79);
  expect(finalItemPrice({ id: "bundle-math", price: 79 }, pct)).toBe(79);
});

const bundleCampaign = (end: string, bundle_discount_percent = 50, enabled = true) => ({
  homepage: {
    festival_offer: { enabled, sale_ends_at: end, discount_percent: 0, bundle_discount_percent },
  },
  bundle_card: { discount_percent: 5 },
});

it("bundle-only campaign discounts bundles without touching kit prices", () => {
  const data = bundleCampaign("2030-01-05T23:59:59+05:30");
  expect(getBundleDiscountPercent(data)).toBe(50);
  // Kits stay full price: no site-wide sale percent in bundle-only mode.
  expect(getSalePct(data)).toBe(0);
});

it("bundle discount falls back to the everyday bundle_card % outside the campaign", () => {
  expect(getBundleDiscountPercent(bundleCampaign("2025-01-01T00:00:00Z"))).toBe(5);
  expect(getBundleDiscountPercent(bundleCampaign("", 50, false))).toBe(5);
  expect(getBundleDiscountPercent(bundleCampaign("", 91))).toBe(5);
  expect(getBundleDiscountPercent({ bundle_card: { discount_percent: 12 } })).toBe(12);
  expect(getBundleDiscountPercent(undefined)).toBe(5);
  expect(getBundleDiscountPercent({})).toBe(5);
});
