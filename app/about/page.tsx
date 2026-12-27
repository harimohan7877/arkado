"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import CartNavbar from "@/components/CartNavbar";
import Footer from "@/components/Footer";
import type { Settings } from "@/lib/store-types";
import { DEFAULT_SETTINGS, getCleanWhatsAppNumber } from "@/lib/default-settings";
import { WhatsappIcon, CheckCircleIcon } from "@/components/icons";

const story = "Arkado is an independent exam preparation platform. We create our own study kits for national and state exams, from SSC and banking to state CETs.";
const features = [
  "Subject-wise practice books and full-length mock tests",
  "Printable PDF notes and sample questions",
  "Computer-based tests on mobile and desktop",
  "Digital delivery by email",
];

export default function AboutPage() {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.ok ? r.json() : null)
      .then(setSettings)
      .catch(() => {});
  }, []);

  const about = settings?.about;
  const founder = about?.founder_name?.trim() || "Harimohan Sharma";
  const location = about?.founder_location?.trim();
  const village = location && !/sardarshahar/i.test(location)
    ? location : DEFAULT_SETTINGS.contact?.address;
  const intro = about?.story?.trim();
  const subtitle = about?.subtitle?.trim();
  const highlights = about?.highlights?.filter(Boolean);
  const whatsappUrl = settings?.social?.whatsapp_url ||
    `https://wa.me/${getCleanWhatsAppNumber(settings)}`;

  return (
    <div className="min-h-screen flex flex-col bg-white text-stone-900">
      <CartNavbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8 sm:py-14">
        <header className="rounded-3xl bg-amber-50 px-5 py-7 sm:p-10">
          <h1 className="text-3xl font-black tracking-tight sm:text-5xl">{about?.title || "About Arkado"}</h1>
          <p className="mt-4 max-w-2xl text-lg font-semibold text-amber-900">
            {subtitle && !/deep-level analysis|marketplace/i.test(subtitle)
              ? subtitle : "Exam preparation for students across India"}
          </p>
          <p className="mt-3 max-w-2xl leading-7 text-stone-700">
            {intro && !/marketplace/i.test(intro) ? intro : story}
          </p>
          <Link href="/free-mock-tests" className="mt-6 inline-flex rounded-xl bg-amber-800 px-5 py-3 text-sm font-bold text-white hover:bg-amber-900">
            Try a free mock test →
          </Link>
        </header>

        <div className="my-9 grid gap-8 md:grid-cols-2 md:gap-12">
          <section>
            <h2 className="text-xl font-bold">Meet the founder</h2>
            <p className="mt-3 leading-7 text-stone-700">
              <strong>{founder}</strong> founded Arkado in 2026.
              He is from Dhadhriya Banirotan, a village in Churu, Rajasthan, and holds a BCA degree from MGSU.
            </p>
            <h2 className="mt-6 text-xl font-bold">Our mission</h2>
            <p className="mt-3 leading-7 text-stone-700">
              We want students in villages and small towns to have affordable access to exam practice.
              Students can start with one subject or choose a bundle for their exam.
            </p>
          </section>
          <section>
            <h2 className="text-xl font-bold">How we build a study kit</h2>
            <p className="mt-3 leading-7 text-stone-700">
              We start with the latest syllabus and review the past five years of papers where available.
              Recurring topics guide our practice questions. On the kit page, look for a sample PDF or a timed computer-based test (CBT) to try before buying.
            </p>
            <ul className="mt-4 space-y-3 text-sm text-stone-700">
              {(highlights?.length ? highlights : features).map((item, index) => (
                <li key={index} className="flex gap-2">
                  <CheckCircleIcon size={16} className="mt-0.5 shrink-0 text-amber-800" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="flex flex-col items-start gap-5 rounded-2xl border border-stone-200 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="text-sm leading-6 text-stone-700">
            <h2 className="text-lg font-bold text-stone-900">ARKADO</h2>
            <p>Udyam Registration No. <strong className="inline-block">UDYAM-RJ-11-0091114</strong></p>
            <address className="not-italic">{village}</address>
            <a href="mailto:hello@arkado.store" className="font-semibold text-amber-900 underline underline-offset-4">hello@arkado.store</a>
          </div>
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800">
            <WhatsappIcon size={16} />
            Talk to us on WhatsApp
          </a>
        </section>
      </main>
      <Footer />
    </div>
  );
}
