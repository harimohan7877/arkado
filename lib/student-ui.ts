import type { Settings } from "./store-types";
export const studentDefaults = {
  review_missed: "Review missed questions",
  review_all: "All answers",
  review_topics: "Topics to revisit",
  shared: "Shared exam preview",
  filter_exam: "Filter exams by name",
  digital: "Digital delivery",
  popular: "Popular exam categories",
  view_categories: "View all categories",
  search_error: "Study kits are unavailable right now. Please retry.",
  free_cbt: "Free CBT",
  suggestion: "Did you mean",
  kit_pages: "Study kit pages",
  page_label: "Page",
  kit_count: "study kits",
  loading: "Searching…",
  empty: "No products found",
  empty_hint: "Try different keywords.",
  all_products: "All Products",
  kit_previews: "Study kit CBT previews",
  timed_sets: "20-question exam practice",
  heading: "Study Kits & Mock Tests for India’s Competitive Exams",
  description: "Find solved MCQs, printable notes and timed mock tests for exams across India.",
  search_placeholder: "Search exams or subjects",
  browse_label: "Explore Exams",
  mock_label: "Free Mock Tests",
  preview_title: "Try a CBT question",
  html_note:
    "Selected kits include downloadable HTML tests. Open them in a browser on your phone or PC.",
  hint: "Choose an answer to see the solution.",
  correct: "Correct!",
  incorrect: "Check the solution",
  builder: "Choose your study kits",
  buy: "Buy Now",
  try_demo: "Try Free CBT",
  delivery:
    "Ready kits are available instantly after payment confirmation, on your order page and by email. If your order needs preparation, we’ll email the links within 1 hour.",
  guest: "Guest checkout",
  sign_in: "Sign in instead",
  choose: "Choose your exam",
  pin_exam: "Pin exam on this device",
  unpin_exam: "Unpin exam",
  pin_limit: "Unpin an exam first to make room.",
  pinned_exams: "Pinned exams",
  next_practice: "Suggested next",
  latest_result: "Latest result",
  clear: "Clear history",
  resume: "Resume test",
  results: "Last score",
  palette: "Question palette",
  reset: "Clear progress",
  all: "All",
  attempted: "Attempted",
  unattempted: "Unattempted",
  confirm_reset: "Clear saved attempts and scores for the listed tests on this device?",
  no_tests: "No timed sets match these filters.",
  saved: "My exam",
  save_kit: "Save kit on this device",
  remove_saved: "Remove saved kit",
  saved_kits: "Saved kits on this device",
  saved_full: "Remove a saved kit on Home before saving another.",
  saved_error: "Could not update saved kits. Check browser storage.",
  recent: "Recently viewed",
  practice: "Free mock tests",
  view_all_tests: "View all",
  start_test: "Start test",
  retake_test: "Retake test",
  view_score: "View result",
  accuracy: "Accuracy",
  questions: "questions",
  minutes_short: "min",
  exam_kits: "Kits for your exam",
  history_options: "History options",
  close_picker: "Close",
  clear_exam: "All exams",
  exam_papers: "Exam CBT",
  how: "How Arkado works",
  steps:
    "Find your exam | Preview a sample where available | Pay once and receive your files by email",
  community: "Get exam updates on WhatsApp",
  states: "Explore by state",
  exam_calendar:"Exam calendar",
  calendar_note:"Dates follow Indian Standard Time. Check the official notice for your shift and any revisions.",
  calendar_range:"Date range",
  today:"Today",
  tomorrow:"Tomorrow",
  ongoing:"Exam window open",
  days_left:"days left",
  notice:"Official notice",
  revision:"Find revision kits",
  find_kits:"Find kits",
  no_dates:"No confirmed dates to show. Check back for updates.",
  week:"Next 7 days",
  month_window:"Next 30 days",
  upcoming: "Upcoming exams",
  reviews: "Student experiences",
  library: "Free CBT Mock Tests",
  home: "Home",
  exams: "Exams",
  tests: "Free tests",
  cart: "Cart",
  account: "Account",
};
export function studentCopy(settings?: Settings | null) {
  const config = settings?.homepage?.discovery_hero;
  const copy = { ...studentDefaults };
  for (const key of Object.keys(copy) as (keyof typeof copy)[]) {
    const value = config?.[key];
    if (typeof value === "string" && value.trim()) copy[key] = value.trim();
  }
  return copy;
}
export function validResourceLink(url?: string) {
  try {
    const u = new URL(url || "");
    if (u.protocol !== "https:" || u.username || u.password || u.pathname === "/") return false;
    return (
      u.hostname !== "drive.google.com" ||
      /^\/(?:file\/d\/|drive\/(?:u\/\d+\/)?folders\/)[\w-]+/.test(u.pathname) ||
      (u.pathname === "/open" && !!u.searchParams.get("id"))
    );
  } catch {
    return false;
  }
}

export function validSample(url?: string) {
  if (!url || !validResourceLink(url)) return false;
  const { hostname, pathname } = new URL(url);
  return hostname !== "drive.google.com" || /^\/file\/d\/[\w-]+(?:\/|$)/.test(pathname);
}
