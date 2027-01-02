"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import SearchBar from "@/components/SearchBar";
import HeroOrbital from "@/components/HeroOrbital";
import type { HeroKit } from "@/lib/hero-rotation";
import { applySale, useSiteSale } from "@/lib/sale-pricing";
import { ZapIcon, ShieldIcon, FileTextIcon, MessageSquareIcon } from "@/components/icons";
import type { Category, StudyKit, Settings } from "@/lib/store-types";
import styles from "./HeroSection.module.css";

interface SearchHeroProps {
  settings: Settings | null;
  categories: Category[];
  sampleCourse?: StudyKit;
  heroKits?: HeroKit[];
}

export default function SearchHero({ heroKits = [] }: SearchHeroProps) {
  const heroRef = useRef<HTMLDivElement>(null);
  const { pct: salePct } = useSiteSale();

  const kits: HeroKit[] = heroKits.map((k) => ({
    ...k,
    price: applySale(k.price, salePct),
  }));

  // Subtle spring pointer parallax on desktop fine-pointer devices only.
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    if (
      !window.matchMedia("(pointer: fine)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf: number | null = null;

    const tick = () => {
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      el.style.setProperty("--px", cx.toFixed(4));
      el.style.setProperty("--py", cy.toFixed(4));
      if (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = null;
      }
    };

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onLeave = () => {
      tx = 0;
      ty = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const left = kits.slice(0, 3);
  const right = kits.slice(3, 6);
  const focusTop = kits.slice(0, 3);
  const leftSlots = [styles.slotL1, styles.slotL0, styles.slotL2];
  const rightSlots = [styles.slotR1, styles.slotR0, styles.slotR2];

  const renderBook = (kit: HeroKit, slotClass: string) => (
    <Link
      key={kit.id}
      href={kit.href}
      prefetch={false}
      className={`${styles.bookSlot} ${slotClass}`}
      aria-label={`${kit.shortTitle} — ₹${kit.price}`}
    >
      <div className={styles.book3d}>
        <span className={styles.bookReason}>{kit.tag}</span>
        <div className={styles.bookCover}>
          <Image
            src={kit.cover}
            alt={kit.shortTitle}
            width={150}
            height={225}
            unoptimized
            priority
            decoding="async"
          />
        </div>
        <div className={styles.bookChip}>
          {kit.shortTitle} · ₹{kit.price}
          <em>⚡ Instant</em>
        </div>
      </div>
    </Link>
  );

  return (
    <section className={styles.heroWrap} aria-label="Featured study kits">
      <div ref={heroRef} className={styles.hero}>
        {/* Desktop Left Wing (3 tilted covers + readable bilingual sample sheet) */}
        {left.length > 0 && (
          <div className={`${styles.heroWing} ${styles.wingLeft}`}>
            {left.map((kit, i) => renderBook(kit, leftSlots[i]))}
            <Link
              href={left[0].href}
              prefetch={false}
              className={`${styles.pdfSheet} ${styles.sheetL}`}
              aria-label={`Preview sample page from ${left[0].shortTitle}`}
            >
              <span className={styles.stamp}>SAMPLE</span>
              <div className={styles.pdfHead}>{left[0].sample.head}</div>
              <p className={styles.pdfQ}>{left[0].sample.question}</p>
              <p className={styles.pdfHi}>{left[0].sample.questionHi}</p>
              <div className={styles.pdfAns}>{left[0].sample.answer}</div>
            </Link>
          </div>
        )}

        {/* Center Core */}
        <div className={styles.heroCenter}>
          <span className={styles.trustPill}>
            <span className={styles.pulseDot} />
            Verified Indian EdTech · Udyam RJ-11-0091114
          </span>

          <h1 className={styles.heroTitle}>
            Real Exam-Pattern Kits.
            <br />
            <span className={styles.accent}>Preview Free</span> Before Paying.
          </h1>

          <p className={styles.heroSub}>
            Solved Hindi + English MCQs, printable PDF notes &amp; timed CBT mocks — curated daily
            around upcoming exams.
          </p>

          <div className={styles.searchWrap}>
            <SearchBar placeholder="Search NTPC, CET, SSC..." />
          </div>

          <div className={styles.heroCtas}>
            <Link href="/exams" className={styles.btnPrimary}>
              Explore Exams →
            </Link>
            <Link href="/free-mock-tests" prefetch={false} className={styles.btnOutline}>
              Free Mock Tests
            </Link>
          </div>

          {/* Desktop Top 3 Focus Cards */}
          {focusTop.length > 0 && (
            <div className={styles.focusRow}>
              {focusTop.map((kit) => (
                <Link key={kit.id} href={kit.href} prefetch={false} className={styles.focusCard}>
                  <strong>{kit.shortTitle}</strong>
                  <div className={styles.focusMeta}>
                    <span className={styles.badgeInstant}>⚡ Instant</span>
                    <span>₹{kit.price}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}

          <Link href="/exams" prefetch={false} className={styles.moreExams}>
            View all categories →
          </Link>

          {/* Mobile 3D 6-book Orbital Ring + 180° Flip-to-Peek-Inside */}
          {kits.length > 0 && <HeroOrbital kits={kits} />}
        </div>

        {/* Desktop Right Wing (3 tilted covers + readable bilingual quick sheet) */}
        {right.length > 0 && (
          <div className={`${styles.heroWing} ${styles.wingRight}`}>
            {right.map((kit, i) => renderBook(kit, rightSlots[i]))}
            <Link
              href={right[0].href}
              prefetch={false}
              className={`${styles.pdfSheet} ${styles.sheetR}`}
              aria-label={`Preview sample page from ${right[0].shortTitle}`}
            >
              <span className={styles.stamp}>NOTES</span>
              <div className={styles.pdfHead}>{right[0].sample.head}</div>
              <p className={styles.pdfQ}>{right[0].sample.question}</p>
              <p className={styles.pdfHi}>{right[0].sample.questionHi}</p>
              <div className={styles.pdfAns}>{right[0].sample.answer}</div>
            </Link>
          </div>
        )}
      </div>

      {/* Compact Mobile 2×2 Trust Strip (fits cleanly above bottom dock on 390×844) */}
      <div className={styles.mobileTrustBar}>
        <div className={styles.mobileTrustGrid}>
          <div className={styles.mobileTrustItem}>
            <div className={styles.mobileTrustIcon}>
              <ZapIcon size={14} />
            </div>
            <div>
              <strong>Instant on Ready Kits</strong>
              <span>Email + screen access</span>
            </div>
          </div>
          <div className={styles.mobileTrustItem}>
            <div className={styles.mobileTrustIcon}>
              <ShieldIcon size={14} />
            </div>
            <div>
              <strong>PhonePe Protected</strong>
              <span>UPI, Card &amp; NetBanking</span>
            </div>
          </div>
          <div className={styles.mobileTrustItem}>
            <div className={styles.mobileTrustIcon}>
              <FileTextIcon size={14} />
            </div>
            <div>
              <strong>Udyam Registered</strong>
              <span>Churu, Rajasthan</span>
            </div>
          </div>
          <div className={styles.mobileTrustItem}>
            <div className={styles.mobileTrustIcon}>
              <MessageSquareIcon size={14} />
            </div>
            <div>
              <strong>WhatsApp Support</strong>
              <span>Real founder help</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
