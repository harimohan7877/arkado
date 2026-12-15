import { describe, expect, it } from "vitest";
import { applySettingsPatch, withoutRetiredPaymentSettings } from "@/lib/settings-patch";
import { withCurrentDeliveryCopy, deliveryFaq } from "@/lib/storefront-copy";
import { DEFAULT_DELIVERY_TEXT, DEFAULT_TERMS_TEXT, getEffectiveTermsText } from "@/lib/legal";
import { PHASE_INFO } from "@/lib/track-order";
import type { Settings } from "@/lib/store-types";
import snapshot from "../data/settings.json";

const settings = snapshot as unknown as Settings;

describe("PhonePe storefront settings", () => {
  it("keeps archived configuration out of responses and ignores edits to it", () => {
    const archived = { razorpay_key_secret: "fixture", upi_id: "old", order_messages: { gmail_body: "old" } };
    const stored = { ...archived, ...settings };
    const visible = withCurrentDeliveryCopy(stored);
    for (const key of Object.keys(archived)) expect(visible).not.toHaveProperty(key);
    const patch = withoutRetiredPaymentSettings({ site_name: "Changed", upi_id: null, razorpay_key_secret: "new" });
    expect(applySettingsPatch(stored, patch)).toEqual({ ...stored, ...archived, site_name: "Changed" });
    expect(stored).toMatchObject(archived);
  });

  it("preserves custom policies and highlights while replacing exact retired defaults", () => {
    const policies = { terms_of_service: "Custom terms", delivery_policy: "Custom delivery" };
    const about = { highlights: ["Direct UPI payment (PhonePe / Paytm) — 0% extra fees", "Custom"] };
    const current = withCurrentDeliveryCopy({ ...settings, policies, about });
    expect(current.about?.highlights).toEqual(["Secure online payment via PhonePe", "Custom"]);
    expect(current.policies).toEqual(policies);
    expect(getEffectiveTermsText(policies)).toBe(current.policies?.terms_of_service);
  });

  it("uses the same policy defaults in the snapshot and checkout", () => {
    expect(snapshot.policies.terms_of_service).toBe(DEFAULT_TERMS_TEXT);
    expect(snapshot.policies.delivery_policy).toBe(DEFAULT_DELIVERY_TEXT);
    expect(getEffectiveTermsText()).toBe(DEFAULT_TERMS_TEXT);
    expect(snapshot.homepage.faqs[0]).toEqual(deliveryFaq);
  });

  it("distinguishes pending and delivered orders", () => {
    expect(PHASE_INFO.approved.desc).toMatch(/within 1 hour by email/);
    expect(PHASE_INFO.delivered.desc).toContain("email and order page");
    expect(PHASE_INFO.delivered.desc).not.toMatch(/WhatsApp|1 hour/);
  });
});
