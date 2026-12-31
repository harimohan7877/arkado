/**
 * Arkado Canonical Default Settings
 * Single Source of Truth for fallback values when settings are loading or undefined.
 * Ensures zero-crash across slow networks and eliminates scattered hardcodes.
 */

import { PUBLIC_ADDRESS, publicEmail } from "./business-identity";
import { BundleCardStyle } from "./store-types";

export const DEFAULT_SECTION_ORDER = [
  "hero",
  "categories",
  "trust_strip",
  "featured_bundles",
  "promo_banner",
  "all_products",
  "hot_deals",
  "new_arrivals",
  "faq",
] as const;

export type SectionKey = (typeof DEFAULT_SECTION_ORDER)[number];

const LEGACY_SECTION_ORDER: SectionKey[] = [
  "hero", "trust_strip", "featured_bundles", "promo_banner", "categories",
  "all_products", "hot_deals", "new_arrivals", "faq",
];

export const DEFAULT_BUNDLE_CARD_STYLE: Required<BundleCardStyle> = {
  mobile_cover_height: 150,
  mobile_aspect_ratio: "3/4",
  mobile_grid_cols: 2,
  mobile_card_padding: 8,
  mobile_title_size: "xs",
  mobile_title_lines: 2,

  desktop_cover_height: 240,
  desktop_aspect_ratio: "4/5",
  desktop_grid_cols: 5,
  desktop_card_padding: 14,

  cover_fit: "cover",
  card_gap: 12,
  card_border_radius: "rounded-xl",
  card_shadow: "sm",

  show_discount_badge: true,
  show_exam_tag: false,
  show_rating: true,
  show_pages_format: true,
  show_instant_access: true,

  button_style: "full",
  button_text: "Grab This Deal",
  button_text_mobile: "Buy",
  button_layout: "full_width",
  button_height_mobile: 28,
  show_button_icon: true,
  button_font_size_mobile: "xs",
};

export const DEFAULT_SETTINGS = {
  site_name: "Arkado",
  site_tagline: "Deep-Level Exam Analysis & Pattern-Based Premium Notes",
  currency: "INR",
  whatsapp_support_number: process.env.DEFAULT_WHATSAPP_NUMBER || "917852004401",
  gmail_support_email: publicEmail(process.env.DEFAULT_SUPPORT_EMAIL),

  contact: {
    phone: process.env.DEFAULT_SUPPORT_PHONE || "+91 7852004401",
    whatsapp_number: process.env.DEFAULT_WHATSAPP_NUMBER || "917852004401",
    email: publicEmail(process.env.DEFAULT_SUPPORT_EMAIL),
    address: PUBLIC_ADDRESS,
    support_hours: "10:00 AM - 9:00 PM (All 7 Days)",
  },

  social: {
    whatsapp_url: `https://wa.me/${process.env.DEFAULT_WHATSAPP_NUMBER || "917852004401"}`,
    instagram_url: "https://instagram.com/",
    facebook_url: "https://facebook.com/",
    gmail_url: `mailto:${publicEmail(process.env.DEFAULT_SUPPORT_EMAIL)}`,
    share_enabled: true,
  },

  brand: {
    logo_text: "Arkado",
    logo_badge_text: "STORE",
    logo_accent_color: "#b45309",
    tagline: "Pattern-decoded notes for All-India exams",
    footer_tagline: "All-India exam preparation — deep-level analysis & pattern-based notes.",
  },

  homepage: {
    hero_badge: "2026 PATTERN DECODED",
    hero_headline: "RSMSSB CET & Rajasthan Exam Bundles",
    featured_section_title: "Featured Bundles",
    hot_deals_title: "Today's Hot Deals",
    new_arrivals_title: "New Arrivals",
    categories_section_title: "Browse Top Categories",
    products_section_title: "All Exam Bundles",
    faq_section_title: "Common Questions",
    section_order: [...DEFAULT_SECTION_ORDER],
    sections: {
      hero: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "RSMSSB CET & Rajasthan Exam Bundles" },
      trust_strip: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "Why Choose Arkado" },
      featured_bundles: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "Featured Bundles" },
      promo_banner: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "Crack Any Exam with Deep-Level Analysis" },
      categories: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "Browse Top Categories" },
      all_products: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "All Exam Bundles" },
      hot_deals: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "Today's Hot Deals" },
      new_arrivals: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "New Arrivals" },
      faq: { enabled: true, show_on_mobile: true, show_on_desktop: true, title: "Common Questions" },
    },
    bundle_card_style: { ...DEFAULT_BUNDLE_CARD_STYLE },
    festival_offer: {
      enabled: false,
      strip_enabled: true,
      strip_text: "Save {pct}% on study kits",
      discount_percent: 0,
      bundle_discount_percent: 0,
      badge_text: "NEW YEAR 2027",
      headline_big: "{pct}% OFF",
      headline_small: "ON EVERY BUNDLE",
      subheadline: "Complete Selection Kits",
      cta_text: "Shop Now →",
      cart_sale_label: "🎉 Sale discount ({pct}% OFF):",
      sale_ends_at: "",
      cta_link: "/exams",
    },
  },
} as const;

/** Festival offer field keys (for admin editor + merges). */
export const FESTIVAL_OFFER_FIELDS = [
  "enabled",
  "strip_enabled",
  "strip_text",
  "discount_percent",
  "bundle_discount_percent",
  "badge_text",
  "headline_big",
  "headline_small",
  "subheadline",
  "cta_text",
  "cart_sale_label",
  "sale_ends_at",
  "cta_link",
] as const;

export type FestivalOffer = {
  [K in (typeof FESTIVAL_OFFER_FIELDS)[number]]: K extends "enabled" | "strip_enabled"
    ? boolean
    : K extends "discount_percent" | "bundle_discount_percent"
      ? number
      : string;
};

/**
 * Merged festival-offer config: saved settings over defaults.
 */
export function getFestivalOffer(settings?: any): FestivalOffer {
  const d = DEFAULT_SETTINGS.homepage.festival_offer;
  const s: any = settings?.homepage?.festival_offer || {};
  return {
    enabled: s.enabled === true,
    strip_enabled: s.strip_enabled ?? d.strip_enabled ?? true,
    strip_text: s.strip_text ?? d.strip_text ?? "",
    discount_percent: Number(s.discount_percent ?? d.discount_percent ?? 0) || 0,
    bundle_discount_percent: Number(s.bundle_discount_percent ?? d.bundle_discount_percent ?? 0) || 0,
    badge_text: s.badge_text ?? d.badge_text ?? "",
    headline_big: s.headline_big ?? d.headline_big ?? "",
    headline_small: s.headline_small ?? d.headline_small ?? "",
    subheadline: s.subheadline ?? d.subheadline ?? "",
    cta_text: s.cta_text ?? d.cta_text ?? "",
    cart_sale_label: s.cart_sale_label ?? d.cart_sale_label ?? "",
    sale_ends_at: s.sale_ends_at ?? d.sale_ends_at ?? "",
    cta_link: s.cta_link ?? d.cta_link ?? "/exams",
  };
}

export function activeSalePercent(offer: FestivalOffer): number {
  const pct = offer.discount_percent;
  return offer.enabled && isFestivalSaleLive(offer) && pct > 0 && pct <= 90 ? Math.round(pct) : 0;
}

/**
 * Bundle-only campaign discount % (e.g. New Year: 50% off every bundle,
 * kits stay full price). 0 when no bundle campaign is running.
 */
export function activeBundleDiscountPercent(offer: FestivalOffer): number {
  const pct = offer.bundle_discount_percent;
  return offer.enabled && isFestivalSaleLive(offer) && pct > 0 && pct <= 90 ? Math.round(pct) : 0;
}

/**
 * The bundle discount % in force right now — the single source used by the
 * product-page bundle card AND server checkout validation, so the price a
 * customer sees is always the price checkout recomputes. A live bundle
 * campaign overrides the everyday bundle_card %; when the campaign ends,
 * the everyday % returns on its own.
 */
export function getBundleDiscountPercent(settings?: any): number {
  const campaign = activeBundleDiscountPercent(getFestivalOffer(settings));
  if (campaign > 0) return campaign;
  const bc = settings?.bundle_card;
  return typeof bc?.discount_percent === "number" ? bc.discount_percent : 5;
}

export function applySale(price: number, pct: number): number {
  if (!pct || pct <= 0) return price;
  return Math.max(1, Math.round(price * (1 - pct / 100)));
}

/** True while the configured sale is still running. */
export function isFestivalSaleLive(offer: Pick<FestivalOffer, "sale_ends_at">, nowMs: number = Date.now()): boolean {
  if (!offer.sale_ends_at) return true;
  const t = new Date(offer.sale_ends_at).getTime();
  if (!Number.isFinite(t)) return false;
  return nowMs < t;
}

/**
 * Safe helper to return the validated ordered list of section keys.
 * Ensures all valid sections exist and duplicates or invalid keys are filtered.
 */
export function getOrderedSectionKeys(settings?: any): SectionKey[] {
  const configured: string[] = settings?.homepage?.section_order || [];
  const validKeys = DEFAULT_SECTION_ORDER as readonly string[];
  if (configured.length === LEGACY_SECTION_ORDER.length &&
      LEGACY_SECTION_ORDER.every((key, index) => configured[index] === key)) {
    return [...DEFAULT_SECTION_ORDER];
  }

  const ordered: SectionKey[] = [];
  for (const k of configured) {
    if (validKeys.includes(k) && !ordered.includes(k as SectionKey)) {
      ordered.push(k as SectionKey);
    }
  }
  for (const k of validKeys) {
    if (!ordered.includes(k as SectionKey)) {
      ordered.push(k as SectionKey);
    }
  }
  return ordered;
}

/**
 * Safe helper to check device visibility for a homepage section.
 * Returns { isVisible: boolean, className: string }
 * - isVisible: false if disabled overall or turned OFF on both mobile & desktop
 * - className: "block md:hidden" (mobile only), "hidden md:block" (desktop only), or "" (both)
 */
export function getSectionVisibility(
  settings: any,
  sectionKey: SectionKey
): {
  isVisible: boolean;
  className: string;
} {
  // The Hot Deals shelf uses the same products as Featured. Show it only
  // when shoppers actually have a live storewide discount.
  if (sectionKey === "hot_deals") {
    const offer = getFestivalOffer(settings);
    if (!activeSalePercent(offer)) {
      return { isVisible: false, className: "hidden" };
    }
  }

  if (!settings?.homepage) return { isVisible: true, className: "" };

  const config = settings.homepage?.sections?.[sectionKey];

  let isOverallEnabled = config?.enabled ?? true;
  if (sectionKey === "promo_banner") {
    if (settings.homepage?.promo_banner?.enabled === false) isOverallEnabled = false;
    if (settings.homepage?.sections?.promo_banner?.enabled === false) isOverallEnabled = false;
  }
  if (!isOverallEnabled) {
    return { isVisible: false, className: "hidden" };
  }

  const showMobile = config?.show_on_mobile ?? true;
  const showDesktop = config?.show_on_desktop ?? true;

  if (!showMobile && !showDesktop) {
    return { isVisible: false, className: "hidden" };
  }
  if (showMobile && !showDesktop) {
    return { isVisible: true, className: "block md:hidden" };
  }
  if (!showMobile && showDesktop) {
    return { isVisible: true, className: "hidden md:block" };
  }
  return { isVisible: true, className: "" };
}


/**
 * Safe helper to retrieve WhatsApp phone number (cleaned digits only for wa.me URLs)
 */
export function getCleanWhatsAppNumber(settings?: any): string {
  const raw =
    settings?.contact?.whatsapp_number ||
    settings?.whatsapp_support_number ||
    DEFAULT_SETTINGS.whatsapp_support_number;
  return String(raw).replace(/\D/g, "");
}

/**
 * Safe helper to retrieve display phone number
 */
export function getDisplayPhone(settings?: any): string {
  return (
    settings?.contact?.phone ||
    DEFAULT_SETTINGS.contact.phone
  );
}

/**
 * Safe helper to retrieve effective bundle card style for a section
 */
export function getBundleCardStyle(settings?: any, sectionKey?: string): Required<BundleCardStyle> {
  const globalStyle = settings?.homepage?.bundle_card_style || {};
  const sectionSpecific =
    sectionKey && settings?.homepage?.sections_card_styles?.[sectionKey]
      ? settings.homepage.sections_card_styles[sectionKey]
      : {};
  return {
    ...DEFAULT_BUNDLE_CARD_STYLE,
    ...globalStyle,
    ...sectionSpecific,
  };
}
