export const choices = {
  lang: { hi: "Hindi", en: "English", both: "Hindi + English" },
  kind: { mock: "Mock tests", book: "MCQ books", notes: "Notes / study kits" },
  topic: {
    math: "Maths / Quant",
    reasoning: "Reasoning",
    gk: "GK / Current affairs",
    english: "English",
    hindi: "Hindi",
    science: "Science",
    computer: "Computer",
  },
  stage: { one: "Tier 1", two: "Tier 2", prelim: "Prelims", main: "Mains" },
  sort: { low: "Price ↑", high: "Price ↓" },
};
export type Filters = Partial<Record<keyof typeof choices, string>>;
export const keys = Object.keys(choices) as (keyof typeof choices)[];
export function readFilters(params: Pick<URLSearchParams, "get">) {
  const filters: Filters = {};
  for (const key of keys) {
    const value = params.get(key);
    if (value && Object.hasOwn(choices[key], value)) filters[key] = value;
  }
  return filters;
}
const topics: Record<string, RegExp> = {
  math: /math|quant|arithmetic|गणित/i,
  reasoning: /reasoning|तर्क/i,
  gk: /\bgk\b|general knowledge|current affairs|सामान्य ज्ञान/i,
  english: /english|अंग्रेजी/i,
  hindi: /hindi|हिंदी|हिन्दी/i,
  science: /science|विज्ञान/i,
  computer: /computer|कंप्यूटर/i,
};
const stages: Record<string, RegExp> = {
  one: /\btier[ -]*(i|1)\b/i,
  two: /\btier[ -]*(ii|2)\b/i,
  prelim: /\bprelim/i,
  main: /\bmains?\b/i,
};
type Kit = { title?: string; badge?: string; language?: string; price?: number };
export function filterKits<T extends Kit>(kits: T[], f: Filters): T[] {
  if (!Object.keys(f).length) return kits;
  const matches = kits.filter((k) => {
    const lang = k.language || "";
    const hi = /hindi|हिन्दी|हिंदी/i.test(lang);
    const en = /english|अंग्रेजी/i.test(lang);
    if ((f.lang === "hi" && !hi) || (f.lang === "en" && !en) || (f.lang === "both" && !(hi && en)))
      return false;
    const title = k.title || "";
    const label = title + " " + (k.badge || "");
    const kind = /\bmock(s| test)?\b|मॉक/i.test(label)
      ? "mock"
      : /mcqs?|प्रश्न बैंक/i.test(label)
        ? "book"
        : /notes|study kit|selection kit|नोट्स/i.test(label)
          ? "notes"
          : "";
    if (f.kind && f.kind !== kind) return false;
    if (f.topic && !topics[f.topic].test(title)) return false;
    return !f.stage || stages[f.stage].test(title);
  });
  if (f.sort)
    matches.sort((a, b) => ((a.price ?? 0) - (b.price ?? 0)) * (f.sort === "low" ? 1 : -1));
  return matches;
}
