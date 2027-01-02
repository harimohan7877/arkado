"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { HeroKit } from "@/lib/hero-rotation";
import styles from "./HeroSection.module.css";

interface HeroOrbitalProps {
  kits: HeroKit[];
}

function normIdx(deg: number, total: number) {
  const step = 360 / total;
  return (((Math.round(-deg / step)) % total) + total) % total;
}

function projectDeg(velDegPerSec: number, decel = 0.992) {
  return ((velDegPerSec / 1000) * decel) / (1 - decel) * 0.22;
}

export default function HeroOrbital({ kits }: HeroOrbitalProps) {
  const total = kits.length;
  const stepDeg = total > 0 ? 360 / total : 60;

  const viewportRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const angleRef = useRef(0);
  const velRef = useRef(0);
  const targetRef = useRef(0);
  const springRef = useRef(false);
  const draggingRef = useRef(false);
  const movedRef = useRef(0);
  const histRef = useRef<{ x: number; t: number }[]>([]);
  const downIdxRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const lastIdxRef = useRef(0);
  const reducedRef = useRef(false);
  const flippedRef = useRef(-1);

  const [activeIdx, setActiveIdx] = useState(0);
  const [flippedIdx, setFlippedIdx] = useState(-1);

  function applyLayout(forceSync = false) {
    if (!total) return;
    const angle = angleRef.current;
    const curIdx = normIdx(angle, total);

    cardRefs.current.forEach((el, i) => {
      if (!el) return;
      const aDeg = angle + i * stepDeg;
      const rad = (aDeg * Math.PI) / 180;
      const sin = Math.sin(rad);
      const cos = Math.cos(rad);
      const depth = (cos + 1) / 2;
      const backAmt = Math.max(0, -cos);

      const x = sin * (102 + backAmt * 66);
      const z = cos * 112;
      const y = (1 - depth) * -17 + (backAmt > 0 ? -3 : 0);
      const scale = 0.58 + depth * 0.42;
      const rotY = sin * (24 + backAmt * 11);
      const rotZ = sin * backAmt * 8;
      const opacity = depth > 0.5 ? 0.90 + (depth - 0.5) * 0.20 : 0.22 + depth * 0.48;
      const zIndex = Math.round(depth * 100);

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) scale(${scale.toFixed(3)}) rotateY(${rotY.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg)`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(zIndex);
      el.style.filter =
        depth > 0.7
          ? "none"
          : `brightness(${(0.76 + depth * 0.24).toFixed(2)}) saturate(${(0.72 + depth * 0.28).toFixed(2)})`;
      el.style.setProperty("--sheen", (sin * 1.4).toFixed(2));

      const tag = el.querySelector<HTMLElement>("[data-orb-tag]");
      if (tag) tag.style.opacity = depth > 0.90 ? "1" : "0";
    });

    if (shadowRef.current) {
      const pulse = 1 + Math.abs(Math.sin((angle * Math.PI) / 60)) * 0.08;
      shadowRef.current.style.transform = `translateX(-50%) scaleX(${pulse.toFixed(3)})`;
    }

    if (forceSync || curIdx !== lastIdxRef.current) {
      if (!forceSync && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(5);
        } catch {
          // ignore unsupported vibration errors
        }
      }
      lastIdxRef.current = curIdx;
      setActiveIdx(curIdx);
      if (flippedRef.current !== -1 && flippedRef.current !== curIdx) {
        flippedRef.current = -1;
        setFlippedIdx(-1);
      }
    }
  }

  function stepPhysics(now: number) {
    const dt = lastFrameRef.current ? Math.min(0.034, (now - lastFrameRef.current) / 1000) : 0.016;
    lastFrameRef.current = now;

    if (!draggingRef.current && springRef.current) {
      if (reducedRef.current) {
        angleRef.current = targetRef.current;
        velRef.current = 0;
        springRef.current = false;
      } else {
        const omega = 13.5;
        const zeta = 0.82;
        const disp = angleRef.current - targetRef.current;
        const acc = -omega * omega * disp - 2 * zeta * omega * velRef.current;
        velRef.current += acc * dt;
        angleRef.current += velRef.current * dt;

        if (Math.abs(disp) < 0.08 && Math.abs(velRef.current) < 0.4) {
          angleRef.current = targetRef.current;
          velRef.current = 0;
          springRef.current = false;
        }
      }
    }

    applyLayout();
    if (draggingRef.current || springRef.current) {
      rafRef.current = requestAnimationFrame(stepPhysics);
    } else {
      rafRef.current = null;
      lastFrameRef.current = 0;
    }
  }

  function kickPhysics() {
    if (!rafRef.current) {
      lastFrameRef.current = 0;
      rafRef.current = requestAnimationFrame(stepPhysics);
    }
  }

  function stepOrbit(dir: number) {
    flippedRef.current = -1;
    setFlippedIdx(-1);
    const curSnap = Math.round(angleRef.current / stepDeg);
    targetRef.current = (curSnap - dir) * stepDeg;
    springRef.current = true;
    kickPhysics();
  }

  function goToIdx(targetIdx: number) {
    flippedRef.current = -1;
    setFlippedIdx(-1);
    const curIdx = normIdx(angleRef.current, total);
    let diff = targetIdx - curIdx;
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
    const curSnap = Math.round(angleRef.current / stepDeg);
    targetRef.current = (curSnap - diff) * stepDeg;
    springRef.current = true;
    kickPhysics();
  }

  function toggleFlipActive() {
    const idx = normIdx(angleRef.current, total);
    const next = flippedRef.current === idx ? -1 : idx;
    flippedRef.current = next;
    setFlippedIdx(next);
  }

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedRef.current = e.matches;
    };
    mq.addEventListener("change", onChange);
    applyLayout(true);
    return () => {
      mq.removeEventListener("change", onChange);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-orb-cta]")) return;
    draggingRef.current = true;
    springRef.current = false;
    velRef.current = 0;
    movedRef.current = 0;
    histRef.current = [{ x: e.clientX, t: performance.now() }];
    const cardEl = (e.target as HTMLElement).closest<HTMLElement>("[data-orb-idx]");
    downIdxRef.current = cardEl ? Number(cardEl.dataset.orbIdx) : null;
    e.currentTarget.setPointerCapture(e.pointerId);
    kickPhysics();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const hist = histRef.current;
    const dx = e.clientX - hist[hist.length - 1].x;
    movedRef.current += Math.abs(dx);
    angleRef.current += dx * 0.58;
    hist.push({ x: e.clientX, t: performance.now() });
    if (hist.length > 6) hist.shift();
  };

  const handlePointerEnd = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (movedRef.current < 8 && downIdxRef.current !== null) {
      const idx = downIdxRef.current;
      if (idx === normIdx(angleRef.current, total)) {
        toggleFlipActive();
      } else {
        goToIdx(idx);
      }
      return;
    }
    const hist = histRef.current;
    const first = hist[0];
    const last = hist[hist.length - 1];
    const dtMs = Math.max(12, last.t - first.t);
    const pxPerSec = ((last.x - first.x) / dtMs) * 1000;
    velRef.current = pxPerSec * 0.58;
    const projected = reducedRef.current ? angleRef.current : angleRef.current + projectDeg(velRef.current);
    targetRef.current = Math.round(projected / stepDeg) * stepDeg;
    springRef.current = true;
    kickPhysics();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepOrbit(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepOrbit(1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleFlipActive();
    }
  };

  if (!kits.length) return null;
  const activeKit = kits[activeIdx] || kits[0];

  return (
    <div className={styles.orbitalWrap}>
      <div
        ref={viewportRef}
        className={styles.orbitalViewport}
        tabIndex={0}
        role="region"
        aria-label="Swipeable 3D featured study kits"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
      >
        <div ref={shadowRef} className={styles.orbitalShadow} />
        {kits.map((kit, i) => {
          const isFlipped = flippedIdx === i;
          return (
            <div
              key={kit.id}
              data-orb-idx={i}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              className={`${styles.orbCard} ${isFlipped ? styles.orbFlipped : ""}`}
            >
              <div className={styles.orbInner}>
                <div className={`${styles.orbFace} ${styles.orbFront}`}>
                  <span data-orb-tag className={styles.orbTag}>
                    {kit.tag}
                  </span>
                  <Image
                    src={kit.cover}
                    alt={kit.shortTitle}
                    width={120}
                    height={180}
                    unoptimized
                    draggable={false}
                    loading={i === 0 ? "eager" : "lazy"}
                    decoding="async"
                  />
                  <div className={styles.orbSheen} />
                </div>
                <div className={`${styles.orbFace} ${styles.orbBack}`}>
                  <div>
                    <div className={styles.bkHead}>
                      <span>SAMPLE PAGE</span>
                      <span>↻</span>
                    </div>
                    <p className={styles.bkQ}>{kit.sample.question}</p>
                    <p className={styles.bkHi}>{kit.sample.questionHi}</p>
                    <div className={styles.bkAns}>{kit.sample.answer}</div>
                  </div>
                  <Link
                    data-orb-cta
                    href={kit.href}
                    prefetch={false}
                    className={styles.bkCta}
                    onClick={(e) => e.stopPropagation()}
                  >
                    Open Full Kit · ₹{kit.price} →
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.orbCaption}>
        <div className={styles.orbCapText}>
          <strong>{activeKit.shortTitle}</strong>
          <div className={styles.orbCapMeta}>
            <span>₹{activeKit.price} ·</span>
            ⚡ Instant Download
          </div>
        </div>
        <button type="button" className={styles.orbPeekBtn} onClick={toggleFlipActive}>
          {flippedIdx === activeIdx ? "Front Cover ↻" : "Peek Inside ↻"}
        </button>
      </div>

      <div className={styles.orbControls}>
        <button
          type="button"
          className={styles.orbArrow}
          aria-label="Previous kit"
          onClick={() => stepOrbit(-1)}
        >
          ‹
        </button>
        <div className={styles.orbDots}>
          {kits.map((kit, i) => (
            <button
              key={kit.id}
              type="button"
              aria-label={`Go to ${kit.shortTitle}`}
              aria-current={i === activeIdx ? "true" : undefined}
              className={`${styles.orbDot} ${i === activeIdx ? styles.orbDotActive : ""}`}
              onClick={() => goToIdx(i)}
            />
          ))}
        </div>
        <button
          type="button"
          className={styles.orbArrow}
          aria-label="Next kit"
          onClick={() => stepOrbit(1)}
        >
          ›
        </button>
      </div>
      <p className={styles.orbHint}>Swipe / drag 3D ring to spin · Tap front book to flip sample page</p>
    </div>
  );
}
