import { expect, it } from "vitest";
import { normalizeOfferPrice, syncDescriptionPrice } from "@/lib/product-schema";

it("formats valid numeric and string prices to 2 decimals without commas or symbols", () => {
  expect(normalizeOfferPrice(49)).toEqual({ numeric: 49, formatted: "49.00" });
  expect(normalizeOfferPrice("79.00")).toEqual({ numeric: 79, formatted: "79.00" });
  expect(normalizeOfferPrice("1,199")).toEqual({ numeric: 1199, formatted: "1199.00" });
});

it("rejects empty, zero, negative, or invalid prices", () => {
  expect(normalizeOfferPrice(0)).toBeNull();
  expect(normalizeOfferPrice(-10)).toBeNull();
  expect(normalizeOfferPrice("")).toBeNull();
  expect(normalizeOfferPrice(null)).toBeNull();
  expect(normalizeOfferPrice(undefined)).toBeNull();
  expect(normalizeOfferPrice(Number.NaN)).toBeNull();
  expect(normalizeOfferPrice("₹49")).toBeNull();
});

it("replaces stale rupee prices in imported descriptions to match the live offer price", () => {
  expect(
    syncDescriptionPrice(
      "Prepare KVS PGT 2026 General Hindi with 750 MCQs. Only ₹79 on Arkado.",
      49
    )
  ).toBe("Prepare KVS PGT 2026 General Hindi with 750 MCQs. Only ₹49 on Arkado.");

  expect(
    syncDescriptionPrice("OICL AO Generalist practice kit at ₹69. English medium.", 49)
  ).toBe("OICL AO Generalist practice kit at ₹49. English medium.");

  expect(
    syncDescriptionPrice("Study kit with 1,000 MCQs. Printable PDF.", 59)
  ).toBe("Study kit with 1,000 MCQs. Printable PDF.");
});
