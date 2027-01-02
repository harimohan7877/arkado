import { expect, it } from "vitest";
import { pickDailyHeroSix, scoreHeroKit, type RawHeroCandidate } from "@/lib/hero-rotation";

const samplePool: RawHeroCandidate[] = [
  {
    id: "rrb-ntpc-12th-level-maths-1000-mcq-book",
    slug: "rrb-ntpc-12th-level-maths-1000-mcq-book",
    title: "RRB NTPC 12th Level 2026 : Maths 1,500 MCQs",
    exam_id: "5102",
    category: "railways",
    price: 59,
    original_price: 249,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/a.jpg",
    sample_pdf_url: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/a.pdf",
    demo_html_mock_url: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/a.html",
    is_active: true,
  },
  {
    id: "unprepared-kit",
    slug: "unprepared-kit",
    title: "Unprepared Exam Kit",
    exam_id: "9999",
    category: "ssc",
    price: 49,
    original_price: 199,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/u.jpg",
    sample_pdf_url: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/u.pdf",
    demo_html_mock_url: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/u.html",
    is_active: true,
  },
  {
    id: "rajasthan-patwari-gk_gs_ca-1000-mcq-book",
    slug: "rajasthan-patwari-gk_gs_ca-1000-mcq-book",
    title: "Rajasthan Patwari 2026 : GK & Current Affairs",
    exam_id: "5125",
    category: "rajasthan",
    price: 59,
    original_price: 249,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/b.jpg",
    sample_pdf_url: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/b.pdf",
    is_active: true,
  },
  {
    id: "ssc-cgl-5-full-mock-tests-bundle",
    slug: "ssc-cgl-5-full-mock-tests-bundle",
    title: "SSC CGL 2026 : 5 Full Mock Tests",
    exam_id: "5001",
    category: "ssc",
    price: 49,
    original_price: 199,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/c.png",
    sample_pdf_url: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/c.pdf",
    is_active: true,
  },
  {
    id: "sbi-clerk-english-1000-mcq-book",
    slug: "sbi-clerk-english-1000-mcq-book",
    title: "SBI Clerk 2026 : English 1,000 MCQs",
    exam_id: "5304",
    category: "banking",
    price: 49,
    original_price: 199,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/d.jpg",
    is_active: true,
  },
  {
    id: "haryana-cet-group-c-computer-1000-mcq-book",
    slug: "haryana-cet-group-c-computer-1000-mcq-book",
    title: "Haryana CET 2026 : Computer",
    exam_id: "4201",
    category: "haryana",
    price: 49,
    original_price: 199,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/e.jpg",
    is_active: true,
  },
  {
    id: "bihar-police-si-5-full-mock-tests-bundle",
    slug: "bihar-police-si-5-full-mock-tests-bundle",
    title: "Bihar Police SI 2026 : 10 Mock Tests",
    exam_id: "3011",
    category: "bihar",
    price: 69,
    original_price: 299,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/f.jpg",
    is_active: true,
  },
  {
    id: "mpsc-civil-judge-5-full-mock-tests",
    slug: "mpsc-civil-judge-5-full-mock-tests",
    title: "MPSC Civil Judge 2026 : 5 Mock Tests",
    exam_id: "8342",
    category: "maharashtra",
    price: 69,
    original_price: 299,
    cover_image: "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev/g.jpg",
    is_active: true,
  },
];

const ready = new Set(samplePool.filter((k) => k.id !== "unprepared-kit").map((k) => k.id));

it("hard-gates unprepared kits out of scoring and hero selection", () => {
  expect(scoreHeroKit(samplePool[1], { deliveryReady: false, daysToExam: 10 })).toBe(0);
  const picked = pickDailyHeroSix(samplePool, ready, { "9999": 5, "5102": 26 }, "2027-01-02");
  expect(picked).toHaveLength(6);
  expect(picked.some((k) => k.id === "unprepared-kit")).toBe(false);
  expect(picked.every((k) => k.deliveryReady === true)).toBe(true);
});

it("prefers distinct categories and never exposes drive_url", () => {
  const withSecret = samplePool.map((k) => ({
    ...k,
    drive_url: "https://drive.google.com/drive/folders/SECRET",
  })) as RawHeroCandidate[];
  const picked = pickDailyHeroSix(withSecret, ready, { "5102": 26, "5304": 21 }, "2027-01-02");
  expect(new Set(picked.map((k) => k.category)).size).toBe(6);
  expect(JSON.stringify(picked)).not.toContain("SECRET");
  expect(JSON.stringify(picked)).not.toContain("drive_url");
});

it("rotates deterministically across IST dates", () => {
  const day1 = pickDailyHeroSix(samplePool, ready, { "5102": 26 }, "2027-01-02").map((k) => k.id);
  const day2 = pickDailyHeroSix(samplePool, ready, { "5102": 26 }, "2027-01-03").map((k) => k.id);
  expect(day1).not.toEqual(day2);
  expect(pickDailyHeroSix(samplePool, ready, { "5102": 26 }, "2027-01-02").map((k) => k.id)).toEqual(day1);
});

it("keeps focus pill short titles crisp without ugly mid-word clipping", () => {
  const shortReady = new Set(["jee-main", "ibps-rrb", "bpsc-72"]);
  const pool = [
    {
      id: "jee-main",
      title: "JEE Main Paper 1 - Paper 1 5 Full Mock Tests",
      category: "engineering",
      price: 69,
      cover_image: "https://example.org/1.webp",
      is_active: true,
    },
    {
      id: "ibps-rrb",
      title: "IBPS RRB Clerk 20 Mock Tests Series",
      category: "banking",
      price: 99,
      cover_image: "https://example.org/2.webp",
      is_active: true,
    },
    {
      id: "bpsc-72",
      title: "BPSC 72nd CCE Current Affairs 2026",
      category: "bihar",
      price: 49,
      cover_image: "https://example.org/3.webp",
      is_active: true,
    },
  ];
  const picked = pickDailyHeroSix(pool, shortReady, {}, "2027-01-02", 3);
  const byId = Object.fromEntries(picked.map((k) => [k.id, k.shortTitle]));
  expect(byId["jee-main"]).toBe("JEE Main Paper 1");
  expect(byId["ibps-rrb"]).toBe("IBPS RRB Clerk");
  expect(byId["bpsc-72"]).toBe("BPSC 72nd CCE");
});
