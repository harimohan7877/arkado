"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Settings } from "@/lib/store-types";
import { fetchWithCache } from "@/lib/store-hooks";
import { DEFAULT_SETTINGS, getSectionVisibility } from "@/lib/default-settings";
import { getSocialProfile, getWhatsAppChannel } from "@/lib/public-social-links";
import {
  PhoneIcon,
  MailIcon,
  MapPinIcon,
  WhatsappIcon,
  ShieldIcon,
  ZapIcon,
  CheckCircleIcon,
  FileTextIcon,
} from "@/components/icons";

export default function Footer({ settings: settingsProp }: { settings?: Settings | null }) {
  const [settings, setSettings] = useState<Settings | null>(() =>
    settingsProp !== undefined ? settingsProp : null
  );

  useEffect(() => {
    if (settingsProp !== undefined) return;
    fetchWithCache<Settings>("/api/settings")
      .then((data) => {
        if (data && typeof data === "object") setSettings(data);
      })
      .catch(() => {});
  }, [settingsProp]);

  const brand = settings?.brand || {};
  const social = settings?.social || {};
  const homepage = settings?.homepage || {};

  // Same anchor rule as Navbar (ticket 09): the Hot Deals quick link only
  // renders when the homepage section exists, so it never points at a
  // missing target. Defaults to visible while settings are loading.
  const showHotDeals = getSectionVisibility(settings, "hot_deals").isVisible;

  const logoText = brand.logo_text || "Arkado";
  const footerTagline = brand.footer_tagline || "All-India exam preparation — deep-level analysis & pattern-based notes.";

  const whatsappUrl = social.whatsapp_url || DEFAULT_SETTINGS.social.whatsapp_url;
  const instagramUrl = getSocialProfile(social.instagram_url, "instagram.com");
  const facebookUrl = getSocialProfile(social.facebook_url, "facebook.com");
  const whatsappChannel = getWhatsAppChannel(social.whatsapp_channel_url);
  const gmailUrl = social.gmail_url || "mailto:hello@arkado.store";

  return (
    <footer className="bg-stone-950 text-stone-300 mt-16">
      {/* CTA strip */}
      <div className="border-b border-stone-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-gradient-to-r from-amber-700 via-amber-800 to-amber-900 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
            <div>
              <h3 className="font-extrabold text-white text-lg sm:text-xl">
                Ready to crack your exam?
              </h3>
              <p className="text-sm text-amber-100 mt-1">
                Deep-level analysis &amp; pattern-based notes, topic-wise MCQs and full mock tests for All-India exams.
              </p>
            </div>
            <Link
              href="/exams"
              className="px-5 py-3 bg-stone-950 hover:bg-stone-900 text-white font-bold text-sm rounded-lg transition shadow-md flex items-center gap-2 whitespace-nowrap"
            >
              <span>Explore Bundles</span>
              <span>→</span>
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
            {[
              { icon: <ShieldIcon size={16} />, label: "Secure Direct Payment" },
              { icon: <ZapIcon size={16} />, label: "Digital Delivery" },
              { icon: <FileTextIcon size={16} />, label: "Premium Analysis Notes" },
              { icon: <CheckCircleIcon size={16} />, label: "All-India Coverage" },
            ].map((it) => (
              <div key={it.label} className="flex items-center gap-2 text-xs text-stone-400 bg-stone-900/50 border border-stone-800 rounded-lg px-3 py-2.5">
                <span className="text-amber-500">{it.icon}</span>
                <span className="font-semibold">{it.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1 space-y-3">
            <Link href="/" className="inline-flex items-center bg-white px-3 py-1.5 rounded-xl shadow-xs">
              <Image
                src="/logo.svg"
                alt="Arkado"
                width={120}
                height={37}
                unoptimized
                className="object-contain h-7 w-auto"
              />
            </Link>
            <p className="text-xs text-stone-400 leading-relaxed">
              {footerTagline}
            </p>
            <p className="text-[11px] text-stone-500">
              Registered trade name: Arkado
            </p>
            <div className="flex items-center gap-2 pt-1">
              {[
                { name: "WhatsApp Support", url: whatsappUrl, path: "M12 2a10 10 0 0 0-8.7 15l-1.3 4.8 5-1.3A10 10 0 1 0 12 2z" },
                { name: "Instagram", url: instagramUrl, path: "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M17.5 6.5h.01" },
                { name: "Facebook", url: facebookUrl, path: "M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" },
                { name: "Gmail", url: gmailUrl, path: "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7 M2 4h20v16H2z" },
              ].filter((s) => s.url).map((s) => (
                <a
                  key={s.name}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-md bg-stone-800 hover:bg-amber-600 text-stone-400 hover:text-white flex items-center justify-center transition"
                  aria-label={s.name}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={s.path} />
                  </svg>
                </a>
              ))}
            </div>
            {whatsappChannel && (
              <a href={whatsappChannel} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-amber-200 underline">
                Follow Arkado Exam Updates on WhatsApp
              </a>
            )}
          </div>

          {/* Quick links */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-xs">
              Quick Links
            </h4>
            <Link href="/exams" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              All Exams
            </Link>
            {showHotDeals && (
              <Link href="/#deals" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
                {homepage.hot_deals_title || "Today's Hot Deals"}
              </Link>
            )}
            <Link href="/#courses" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Featured Bundles
            </Link>
            {/* Phase 1 (item 4): Latest Bundles points at the real New
                Arrivals section. "Top Rated" was removed — no rating data
                exists anywhere, so there is no honest destination for it. */}
            <Link href="/#new-arrivals" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Latest Bundles
            </Link>
            <Link href="/download" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              My Purchases
            </Link>
            <Link href="/track-order" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Track Order
            </Link>
          </div>

          {/* Company & Policies */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-xs">
              Company
            </h4>
            <Link href="/about" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              About Us
            </Link>
            <Link href="/contact" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Contact
            </Link>
            <Link href="/refund" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Refund Policy
            </Link>
            <Link href="/privacy" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Privacy Policy
            </Link>
            <Link href="/terms" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Terms of Service
            </Link>
            <Link href="/delivery" className="block text-xs text-stone-400 hover:text-amber-400 transition py-0.5">
              Shipping & Delivery Policy
            </Link>
          </div>

          {/* Contact + Newsletter */}
          <div className="space-y-3 col-span-2 md:col-span-1">
            <h4 className="text-white font-bold uppercase tracking-wider text-xs">
              Get in Touch
            </h4>
            <div className="space-y-1.5 text-xs text-stone-400">
              <a
                href={`tel:${(settings?.contact?.phone || DEFAULT_SETTINGS.contact.phone).replace(/\s+/g, "")}`}
                className="flex items-center gap-2 hover:text-amber-400 transition"
              >
                <PhoneIcon size={12} className="text-amber-500" />
                {settings?.contact?.phone || DEFAULT_SETTINGS.contact.phone}
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-emerald-400 transition"
              >
                <WhatsappIcon size={12} className="text-emerald-500" />
                WhatsApp Chat
              </a>
              <a
                href={`mailto:${settings?.contact?.email || settings?.gmail_support_email || DEFAULT_SETTINGS.contact.email}`}
                className="flex items-center gap-2 hover:text-amber-400 transition"
              >
                <MailIcon size={12} className="text-amber-500" />
                {settings?.contact?.email || settings?.gmail_support_email || DEFAULT_SETTINGS.contact.email}
              </a>
              <div className="flex items-start gap-2 pt-1">
                <MapPinIcon size={12} className="text-amber-500 mt-0.5 shrink-0" />
                <span>{settings?.contact?.address || DEFAULT_SETTINGS.contact.address}</span>
              </div>
            </div>

            {/* Newsletter signup REMOVED (ticket 11): the form had no onSubmit/action
                and no backend exists (no /api/newsletter route) — submitting it only
                reloaded the page while the live copy advertised WhatsApp. The footer
                keeps its working WhatsApp Chat link above. Restore this block only
                with a real, labelled subscribe flow (format validation + feedback). */}
          </div>
        </div>

        <div className="pt-6 mt-8 border-t border-stone-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500">
          <p>© {new Date().getFullYear()} Arkado. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <ShieldIcon size={12} className="text-emerald-500" />
              <span>Secure Online Payment</span>
            </span>
            <span className="opacity-50">|</span>
            <span className="flex items-center gap-1">
              <ZapIcon size={12} className="text-amber-500" />
              <span>Digital Study Material</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
