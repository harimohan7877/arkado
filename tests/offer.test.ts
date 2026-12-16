import { expect, it } from "vitest";
import { getSalePct, finalItemPrice } from "@/lib/sale-pricing";
import { getSectionVisibility, isFestivalSaleLive } from "@/lib/default-settings";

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
