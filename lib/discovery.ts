import type { StudyKit } from "./store-types";

const aliases: Record<string, string> = {
  रेलवे: "railway",
  आरआरबी: "rrb",
  एनटीपीसी: "ntpc",
  एसएससी: "ssc",
  सीजीएल: "cgl",
  यूपीएससी: "upsc",
  राजस्थान: "rajasthan",
  पुलिस: "police",
  सीईटी: "cet",
  गणित: "maths",
  रीजनिंग: "reasoning",
  अंग्रेजी: "english",
  बिहार: "bihar",
  पटवारी: "patwari",
  हरियाणा: "haryana",
  बैंकिंग: "banking",
  रीट: "reet",
  railways: "railway",
  math: "maths",
};
export function normalizeSearch(value: string, expandAliases = true) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .map((word) => (expandAliases && Object.hasOwn(aliases, word) ? aliases[word] : word))
    .join(" ");
}
export function searchTerms(value: string) {
  return normalizeSearch(value.slice(0, 100)).split(" ").filter(Boolean);
}
export function matchesText(text: string, terms: string[]) {
  const normalized = indexedText(text);
  return matchesNormalized(normalized, terms);
}
export const exactWords = new Set(["ssc", "rrb", "ntpc", "upsc", "cet", "cgl", "ibps"]);
export function matchesNormalized(normalized: string, terms: string[]) {
  return terms.every((t) =>
    exactWords.has(t) ? (" " + normalized + " ").includes(" " + t + " ") : normalized.includes(t)
  );
}
export function kitText(c: Partial<StudyKit>) {
  const text = [
    c.title,
    c.slug,
    c.exam_board,
    c.category,
    c.badge,
    ...(Array.isArray(c.subjects) ? c.subjects : []),
  ].join(" ");
  const extra =
    /\brrb\b/i.test(text) && !/\bibps\b/i.test(text)
      ? " railway"
      : /\bibps\b/i.test(text)
        ? " banking"
        : "";
  return indexedText(text + extra);
}
// Preserve original Hindi words for partial queries such as गण before गणित.
export function indexedText(text: string) {
  const normalized = normalizeSearch(text);
  if (!/[\u0900-\u097f]/u.test(text)) return normalized;
  const original = normalizeSearch(text, false);
  return normalized === original ? normalized : normalized + " " + original;
}
export function matchesKit(c: Partial<StudyKit>, terms: string[]) {
  return matchesNormalized(kitText(c), terms);
}

// Only suggest a known spelling, never silently change a student's query.
export function suggestQuery(terms: string[]) {
  const words = [
    "railway",
    "rajasthan",
    "police",
    "constable",
    "graduate",
    "banking",
    "patwari",
    "reasoning",
    "maths",
    "haryana",
    "english",
    "bihar",
  ];
  const corrected = terms
    .map((term) => {
      if (term.length < 5 || words.includes(term)) return term;
      return (
        words.find((word) => {
          let i = 0;
          while (i < term.length && term[i] === word[i]) i++;
          return (
            term.slice(i + 1) === word.slice(i + 1) ||
            term.slice(i) === word.slice(i + 1) ||
            term.slice(i + 1) === word.slice(i) ||
            (term[i] === word[i + 1] &&
              term[i + 1] === word[i] &&
              term.slice(i + 2) === word.slice(i + 2))
          );
        }) ?? term
      );
    })
    .join(" ");
  return corrected === terms.join(" ") ? "" : corrected;
}

// Limit persistent shards to English, digits and Devanagari initials.
export const prefixInitial = /^[a-z0-9अ-हक़-य़०-९]$/u;
