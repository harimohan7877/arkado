/**
 * Zero-load daily Hero rotation algorithm (pure, server-safe).
 *
 * Runs ONCE at build / ISR time with an IST day seed — zero client-side
 * Supabase or API queries. Hard-gates every displayed kit on
 * `deliveryReady === true` (boolean computed server-side from non-empty
 * `drive_url`; raw `drive_url` is NEVER included in output).
 */

export interface HeroSampleSheet {
  head: string;
  question: string;
  questionHi: string;
  answer: string;
}

export interface HeroKit {
  id: string;
  href: string;
  shortTitle: string;
  title: string;
  category: string;
  price: number;
  originalPrice: number;
  cover: string;
  deliveryReady: true;
  hasSamplePdf: boolean;
  hasFreeCbt: boolean;
  tag: string;
  score: number;
  sample: HeroSampleSheet;
}

/**
 * Verified ready-to-deliver kit IDs confirmed live in Supabase (2 Jan 2027).
 * Used ONLY as a safe offline/outage fallback when the daily cached ID query
 * cannot reach Supabase.
 */
export const DEFAULT_READY_HERO_IDS = new Set<string>([
  "rrb-ntpc-12th-level-maths-1000-mcq-book",
  "rajasthan-patwari-gk_gs_ca-1000-mcq-book",
  "ssc-cgl-5-full-mock-tests-bundle",
  "ssc-gd-maths-1000-mcq-book",
  "sbi-clerk-english-1000-mcq-book",
  "haryana-cet-group-c-computer-1000-mcq-book",
  "bihar-police-si-5-full-mock-tests-bundle",
  "rajasthan-cet-grad-2026-bundle",
  "dsssb-dass-grade-ii-tier-i-tier-ii-tier-ii-computer-proficiency",
  "hssc-mining-inspector-geologist-science",
  "mpsc-civil-judge-5-full-mock-tests",
]);

/**
 * Real verified 30-day demand signals from Vercel Analytics + Supabase orders
 * (Dec 2026 – Jan 2027). Keep values honest and grounded in observed data.
 */
const HERO_DEMAND_SIGNALS: Record<string, { orders: number; views: number; label?: string }> = {
  "rrb-ntpc-12th-level-maths-1000-mcq-book": { orders: 1, views: 42, label: "RRB NTPC 12th Maths" },
  "rajasthan-patwari-gk_gs_ca-1000-mcq-book": { orders: 1, views: 20, label: "Rajasthan Patwari GK" },
  "rajasthan-cet-grad-2026-bundle": { orders: 0, views: 34, label: "Rajasthan CET Grad" },
  "ssc-cgl-5-full-mock-tests-bundle": { orders: 1, views: 24, label: "SSC CGL 5 Mocks" },
  "ssc-gd-maths-1000-mcq-book": { orders: 1, views: 20, label: "SSC GD Maths" },
  "sbi-clerk-english-1000-mcq-book": { orders: 1, views: 18, label: "SBI Clerk English" },
  "haryana-cet-group-c-computer-1000-mcq-book": { orders: 1, views: 16, label: "Haryana CET Computer" },
  "bihar-police-si-5-full-mock-tests-bundle": { orders: 0, views: 14, label: "Bihar Police SI Mocks" },
  "mpsc-civil-judge-5-full-mock-tests": { orders: 1, views: 12, label: "MPSC Civil Judge" },
  "hssc-mining-inspector-geologist-science": { orders: 1, views: 10, label: "HSSC Mining Science" },
  "dsssb-dass-grade-ii-tier-i-tier-ii-tier-ii-computer-proficiency": {
    orders: 1,
    views: 10,
    label: "DSSSB DASS Computer",
  },
};

/** Slight priority bump for the 4 core focus categories (Railways, Rajasthan, SSC, Banking). */
const FOCUS_CATEGORY_BONUS: Record<string, number> = {
  railways: 10,
  rajasthan: 9,
  ssc: 9,
  banking: 8,
  haryana: 5,
  bihar: 4,
};

/** Exam-grade bilingual Hindi + English sample sheets (from Arkado syllabus topics). */
const SAMPLE_SHEETS: Record<string, HeroSampleSheet> = {
  maths: {
    head: "Sample PDF Page",
    question: "A train covers 240 km at 60 km/h & returns at 40 km/h. Average speed?",
    questionHi: "एक ट्रेन 240 किमी 60 किमी/घं से जाकर 40 किमी/घं से लौटती है। औसत चाल?",
    answer: "Ans (B) 48 km/h · Trick: 2xy/(x+y)",
  },
  percent: {
    head: "Sample PDF Page",
    question: "A price rises by 25% and then falls by 20%. What is the net % change?",
    questionHi: "मूल्य 25% बढ़ाकर फिर 20% घटाया जाए, तो कुल परिवर्तन कितना होगा?",
    answer: "Ans: 0% · 1.25 × 0.80 = 1.00",
  },
  polity: {
    head: "Sample PDF Page",
    question: "Which Amendment gave constitutional status to Panchayati Raj?",
    questionHi: "किस संविधान संशोधन ने पंचायती राज को संवैधानिक दर्जा दिया?",
    answer: "Ans (B) 73rd Amendment (1992 · 11th Sch.)",
  },
  english: {
    head: "Quick Sheet",
    question: "Neither of the answers ___ correct. (Subject-Verb rule)",
    questionHi: "'Neither of' के साथ हमेशा singular verb लगती है।",
    answer: "Ans: is (not 'are')",
  },
  computer: {
    head: "Sample PDF Page",
    question: "Which memory is volatile and loses data when power turns off?",
    questionHi: "बिजली बंद होने पर किस मेमोरी का डेटा मिट जाता है?",
    answer: "Ans: RAM (Random Access Memory)",
  },
  constitution: {
    head: "Sample PDF Page",
    question: "Which Article establishes the Election Commission of India?",
    questionHi: "भारतीय निर्वाचन आयोग किस अनुच्छेद के अंतर्गत आता है?",
    answer: "Ans: Article 324 (Constitutional Body)",
  },
  reasoning: {
    head: "Sample PDF Page",
    question: "Find the next term: 7, 11, 19, 35, 67, …",
    questionHi: "अगला पद ज्ञात करें: अंतर हर बार दोगुना हो रहा है (+4, +8, +16, +32…)",
    answer: "Ans: 131 · Add 64 to 67",
  },
  science: {
    head: "Sample PDF Page",
    question: "Which lens is used to correct myopia (short-sightedness)?",
    questionHi: "निकट दृष्टि दोष (Myopia) के सुधार के लिए कौन-सा लेंस लगता है?",
    answer: "Ans: Concave lens (अवतल लेंस)",
  },
  ratio: {
    head: "Sample PDF Page",
    question: "Two numbers are in ratio 4:7 and their sum is 121. Smaller number?",
    questionHi: "दो संख्याओं का अनुपात 4:7 और योग 121 है। छोटी संख्या क्या है?",
    answer: "Ans: 44 · 121 ÷ 11 × 4",
  },
};

function pickSampleSheet(kit: { id?: string; title?: string; category?: string }): HeroSampleSheet {
  const hay = `${kit.id || ""} ${kit.title || ""}`.toLowerCase();
  if (/english|grammar|comprehension|vocab/.test(hay)) return SAMPLE_SHEETS.english;
  if (/computer|it\b|ms office/.test(hay)) return SAMPLE_SHEETS.computer;
  if (/reasoning|intelligence|logic/.test(hay)) return SAMPLE_SHEETS.reasoning;
  if (/science|biology|physics|chemistry/.test(hay)) return SAMPLE_SHEETS.science;
  if (/polity|patwari|cet|constitution|civil judge|law/.test(hay)) return SAMPLE_SHEETS.polity;
  if (/bihar|police|si\b|gk/.test(hay)) return SAMPLE_SHEETS.constitution;
  if (/ssc-cgl|ssc-mts|mock/.test(hay)) return SAMPLE_SHEETS.percent;
  if (/ssc-gd|ratio/.test(hay)) return SAMPLE_SHEETS.ratio;
  if (/math|quant|numerical|ntpc/.test(hay)) return SAMPLE_SHEETS.maths;
  const cat = String(kit.category || "").toLowerCase();
  if (cat === "banking") return SAMPLE_SHEETS.english;
  if (cat === "rajasthan") return SAMPLE_SHEETS.polity;
  if (cat === "ssc") return SAMPLE_SHEETS.percent;
  if (cat === "bihar") return SAMPLE_SHEETS.constitution;
  if (cat === "haryana") return SAMPLE_SHEETS.computer;
  return SAMPLE_SHEETS.maths;
}

function buildShortTitle(id: string, title: string): string {
  const preset = HERO_DEMAND_SIGNALS[id]?.label;
  if (preset) return preset;
  const clean = title
    .replace(/\s*\([^()]*\)\s*/g, " ")
    .replace(/\s*[:：]\s*.*$/, "")
    .replace(/\s+[—–-]\s+(?:Paper|Full|Complete|Tier|Mock|Current|General|Solved|Study).*$/i, "")
    .replace(/\s+\d+\s*(?:Full[- ]Length\s*)?Mock(?:\s+Tests?)?(?:\s+Bundle)?.*$/i, "")
    .replace(/\s*Practice (?:Book|Kit)\s*$/i, "")
    .replace(/\s*Complete Selection Kit\s*$/i, "")
    .replace(/\s*Solved MCQs?.*$/i, "")
    .replace(/\s*Full[- ]Length.*$/i, "")
    .replace(/\s*(?:Current Affairs|General English|General Knowledge).*$/i, "")
    .replace(/\s*202[67]\b/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*[—–:\-]+\s*$/, "")
    .trim();
  if (clean.length <= 21) return clean || "Study Kit";
  const cut = clean.slice(0, 21);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace >= 10 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
}

function istDayIndex(todayIST: string): number {
  const parsed = Date.parse(`${todayIST}T00:00:00+05:30`);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.floor(parsed / 86_400_000));
}

export interface RawHeroCandidate {
  id: string;
  slug?: string;
  title?: string;
  exam_id?: string | number;
  category?: string;
  category_id?: string;
  price?: number | string;
  original_price?: number | string;
  cover_image?: string;
  is_active?: boolean;
  sample_pdf_url?: string;
  demo_html_mock_url?: string;
  verified_demo_html_mock_url?: string;
  checked_practice_url?: string;
}

export function scoreHeroKit(
  kit: RawHeroCandidate,
  opts: {
    deliveryReady: boolean;
    daysToExam: number | null;
  }
): number {
  // Hard gate: never promote an unprepared kit in the hero.
  if (!opts.deliveryReady) return 0;
  const urgency =
    opts.daysToExam !== null && opts.daysToExam >= 0
      ? opts.daysToExam <= 45
        ? 100
        : opts.daysToExam <= 90
          ? 60
          : 25
      : 30;
  const hasSample = Boolean(
    typeof kit.sample_pdf_url === "string" && /^https?:\/\//i.test(kit.sample_pdf_url.trim())
  );
  const hasCbt = Boolean(
    kit.verified_demo_html_mock_url ||
      kit.checked_practice_url ||
      (typeof kit.demo_html_mock_url === "string" && /^(\/|https?:\/\/)/i.test(kit.demo_html_mock_url.trim()))
  );
  const proof = (hasSample ? 50 : 0) + (hasCbt ? 50 : 0);
  const signal = HERO_DEMAND_SIGNALS[kit.id] || { orders: 0, views: 0 };
  const category = String(kit.category || kit.category_id || "").toLowerCase();
  const focusBoost = FOCUS_CATEGORY_BONUS[category] || 0;
  const demand = Math.min(100, signal.orders * 22 + signal.views * 1.1 + focusBoost);
  const readiness = 100;
  return Math.round(urgency * 0.35 + readiness * 0.25 + proof * 0.20 + demand * 0.20);
}

function buildReasonTag(
  id: string,
  daysToExam: number | null,
  rank: number
): string {
  const signal = HERO_DEMAND_SIGNALS[id];
  if (rank === 0 && signal && (signal.orders > 0 || signal.views >= 20)) {
    return "#1 Trending";
  }
  if (daysToExam !== null && daysToExam >= 0 && daysToExam <= 45) {
    return `Exam in ${daysToExam}d`;
  }
  if (signal && signal.orders > 0) {
    return "Top Seller";
  }
  if (daysToExam !== null && daysToExam >= 0 && daysToExam <= 90) {
    return `In ${daysToExam}d`;
  }
  return "Instant Kit";
}

/**
 * Selects 6 diverse, ready-to-deliver kits rotated once per IST day.
 * Never attaches or reads raw `drive_url`.
 */
export function pickDailyHeroSix(
  courses: RawHeroCandidate[],
  readyIds: ReadonlySet<string>,
  examDays: Readonly<Record<string, number>>,
  todayIST: string,
  count = 6
): HeroKit[] {
  const eligible = courses
    .filter((k) => {
      if (k.is_active === false) return false;
      if (!readyIds.has(k.id)) return false;
      if (!k.cover_image || !/^https?:\/\//i.test(String(k.cover_image))) return false;
      const p = Number(k.price);
      if (!Number.isFinite(p) || p <= 0) return false;
      return true;
    })
    .map((k) => {
      const examId = String(k.exam_id ?? "");
      const days = Object.hasOwn(examDays, examId) ? examDays[examId] : null;
      const category = String(k.category || k.category_id || "general").toLowerCase();
      const score = scoreHeroKit(k, { deliveryReady: true, daysToExam: days });
      const hasSamplePdf = Boolean(
        typeof k.sample_pdf_url === "string" && /^https?:\/\//i.test(k.sample_pdf_url.trim())
      );
      const hasFreeCbt = Boolean(
        k.verified_demo_html_mock_url ||
          k.checked_practice_url ||
          (typeof k.demo_html_mock_url === "string" &&
            /^(\/|https?:\/\/)/i.test(k.demo_html_mock_url.trim()))
      );
      return { k, days, category, score, hasSamplePdf, hasFreeCbt };
    })
    .sort((a, b) => b.score - a.score || a.k.id.localeCompare(b.k.id));

  if (!eligible.length) return [];

  // Prefer max 1 kit per category first for balanced national representation.
  const diverse: typeof eligible = [];
  const seenCats = new Set<string>();
  for (const row of eligible) {
    if (!seenCats.has(row.category)) {
      diverse.push(row);
      seenCats.add(row.category);
    }
  }
  const topPool = diverse.length >= count ? diverse.slice(0, 10) : eligible.slice(0, 12);

  // Rotate window deterministically once per IST day.
  // Keep index 0 pinned softly to the top focus pool via modulo rotation.
  const rotationPool = topPool.length > count ? topPool : diverse.length >= count ? diverse : eligible;
  const offset = rotationPool.length > 0 ? istDayIndex(todayIST) % rotationPool.length : 0;
  const picked: typeof eligible = [];
  const usedIds = new Set<string>();
  for (let i = 0; i < rotationPool.length && picked.length < count; i++) {
    const candidate = rotationPool[(i + offset) % rotationPool.length];
    if (!usedIds.has(candidate.k.id)) {
      picked.push(candidate);
      usedIds.add(candidate.k.id);
    }
  }
  // If deduplicated pool had fewer than `count`, top up from remaining eligible kits.
  for (const candidate of eligible) {
    if (picked.length >= count) break;
    if (!usedIds.has(candidate.k.id)) {
      picked.push(candidate);
      usedIds.add(candidate.k.id);
    }
  }

  return picked.map((row, idx) => {
    const price = Math.round(Number(row.k.price));
    const originalPrice = Math.max(price, Math.round(Number(row.k.original_price) || price));
    const title = String(row.k.title || row.k.id);
    const slugOrId = String(row.k.slug || row.k.id);
    return {
      id: row.k.id,
      href: `/course/${slugOrId}`,
      shortTitle: buildShortTitle(row.k.id, title),
      title,
      category: row.category,
      price,
      originalPrice,
      cover: String(row.k.cover_image),
      deliveryReady: true,
      hasSamplePdf: row.hasSamplePdf,
      hasFreeCbt: row.hasFreeCbt,
      tag: buildReasonTag(row.k.id, row.days, idx),
      score: row.score,
      sample: pickSampleSheet({ id: row.k.id, title, category: row.category }),
    };
  });
}
