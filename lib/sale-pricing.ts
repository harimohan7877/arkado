/**
 * Site-wide sale pricing — the single source of truth for automatic discounts.
 *
 * When Harimohan sets a discount % in admin (Settings → फेस्टिवल ऑफर),
 * every product price on the site drops automatically: cards, course pages,
 * search, hero, cart totals, the checkout amount.
 *
 * Rules:
 * - Sale applies on top of the course's own price (course.price), rounded.
 * - Synthetic bundle items (id starts with "bundle-") already include the
 *   sale in their computed price — CartDrawer must NOT discount them twice.
 * - When the sale is off or expired, getSalePct returns 0 and every
 *   consumer falls back to the regular price. No code changes needed.
 */
import { useSettings } from "./store-hooks";
import { getFestivalOffer, activeSalePercent, applySale } from "./default-settings";

/** Active site-wide discount %, or 0 when no sale is running. */
export function getSalePct(settings: unknown): number {
  return activeSalePercent(getFestivalOffer(settings));
}

export { applySale };

/** True for synthetic bundle cart items whose price already includes the sale. */
export function isPreDiscountedItem(item: { id?: string }): boolean {
  return typeof item.id === "string" && item.id.startsWith("bundle-");
}

/** Final payable price for a cart/display item under the current sale. */
export function finalItemPrice(item: { id?: string; price: number }, pct: number): number {
  if (isPreDiscountedItem(item)) return item.price;
  return applySale(item.price, pct);
}

/** Fill {pct} placeholders in admin-editable text templates. */
export function fillTemplate(tpl: string, vars: { pct?: number }): string {
  return (tpl || "")
    .replace(/\{pct\}/g, String(vars.pct ?? ""));
}

/** React hook for any component that shows prices. */
export function useSiteSale(): { pct: number; isLive: boolean } {
  const { settings } = useSettings();
  const pct = getSalePct(settings);
  return { pct, isLive: pct > 0 };
}
