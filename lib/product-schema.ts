/**
 * Safe helpers for Google Merchant Center / Schema.org Product markup.
 * Display-only — never used for checkout or payment calculations.
 */

export function normalizeOfferPrice(value: unknown): { numeric: number; formatted: string } | null {
  const numeric = typeof value === "number" ? value : Number(String(value ?? "").replace(/,/g, "").trim());
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const rounded = Math.round(numeric * 100) / 100;
  return { numeric: rounded, formatted: rounded.toFixed(2) };
}

/**
 * Keeps hardcoded rupee prices inside imported meta/short descriptions
 * (e.g. "Only ₹79 on Arkado." / "practice kit at ₹59.") aligned with the
 * live offer price so Product.description never contradicts offers.price.
 */
export function syncDescriptionPrice(text: string, price: number | null): string {
  if (!text || price === null || !Number.isFinite(price) || price <= 0) return text;
  const display = Number.isInteger(price) ? String(price) : price.toFixed(2);
  return text.replace(/\b(only|at)\s+₹\s*[0-9,]+(?:\.[0-9]{1,2})?/gi, (_, prefix: string) => `${prefix} ₹${display}`);
}
