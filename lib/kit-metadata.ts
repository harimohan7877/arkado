import { publicSample } from "./practice-links";

// Only use the resolved kit. Legacy slugs and imported meta titles can have stale counts.
type Kit = {
  title: string;
  format?: string | null;
  language?: string | null;
  pages_count?: string | number | null;
  exam_id?: string | null;
  is_active?: boolean;
  sample_pdf_url?: string | null;
  demo_html_mock_url?: string | null;
  demo_html_mock_enabled?: boolean | null;
};

function shorten(value: string, budget: number) {
  if (value.length <= budget) return value;
  const compact = value.replace(/\s*\([^()]*\)/g, "").trim();
  const cut = compact.length >= 15 ? compact : value;
  if (cut.length <= budget) return cut;
  const prefix = cut.slice(0, budget - 1).replace(/\s+\S*$/, "");
  return prefix.replace(/[,:;\s–—-]+$/, "") + "…";
}

function kitTitle(full: string) {
  const clean = full.replace(/ Practice Book$/i, "").replace(/ Practice Kit$/i, "")
    .replace(/ अभ्यास किट$/, "").replace(/फुल-सिलेबस मॉक टेस्ट/g, "Mock Tests")
    .replace(/Full (?:Pattern-Based|Length) Mock Tests/gi, "Full Mock Tests");
  const split = clean.lastIndexOf(": ");
  if (split <= 0) return shorten(clean, 110);

  const topic = clean.slice(split + 2).trim()
    .replace(/\s*\([^()]{14,}\)$/, (alias, offset) => offset >= 20 ? "" : alias);
  // Keep paper identifiers but drop timing, scoring and repeated exam details.
  const parts = clean.slice(0, split).trim()
    .replace(/\s*\([^()]*पूर्व-चक्र[^()]*\)/g, "")
    .split(/ - (?![^()]*\))/);
  const stage = parts.length > 1 ? parts.pop()!
    .replace(/\s*\(([^()]*)\)$/, (_, info: string) =>
      /^(Paper[- ]|.*ग्रुप )/i.test(info) ? " " + info.split(":")[0] : "") : "";
  const exam = parts.join(" - ")
    .replace(/\(([^()]+) Engineering\)/, "$1")
    .replace(/ – II \((Group II[A]? Services)\)/, " $1")
    .replace(/\s*\([^()]+\)$/, (alias, offset) => offset >= 18 ? "" : alias);
  const paper = /^(लिखित परीक्षा|Written (Examination|Exam|Test|CBT)|ऑनलाइन लिखित परीक्षा)$/i.test(stage)
    ? "" : stage.length > 36 ? "…" + stage.slice(-35).replace(/^\S*\s+/, "") : stage;
  const label = shorten(exam, 55).replace(/\s+[-–]…$/, "…");
  // Spend unused space on the actual subject and count before truncating.
  // Leave enough space for punctuation in the description and JSON-LD name.
  let subject = shorten(topic, 50);
  if (subject.endsWith("…") && !paper) {
    const fullSubject = topic.replace(/\s*\([^()]*\)/g, "")
      .replace(/\s+Complete$/i, "")
      .replace(/ Practice Book (?=— Paper)/i, " ")
      .replace(/ — ([\d,]+) Solved MCQs$/i, " $1 MCQs")
      .trim();
    if (fullSubject && label.length + fullSubject.length + 3 <= 150) subject = fullSubject;
  }
  return [label, subject, paper].filter(Boolean).join(" – ");
}

export function kitMetadata(kit: Kit) {
  const label = kitTitle(kit.title.replace(/\s+/g, " ").trim());
  const title = label.split(" – ").map(part => part.replace(/\([^()]*\)|[()]/g, match =>
    match.length > 1 ? match : match === "(" ? "– " : ""
  )).join(" – ");
  const pages = String(kit.pages_count || "").trim();
  const details = [kit.language, kit.format, /^\d+\+?$/.test(pages) ? pages + " pages" : pages].filter(Boolean);
  const action = /mock test|मॉक टेस्ट/i.test(title) ? "Practice with " : "Study ";
  let description = (title.length + action.length < 155 ? action : "") + title + ".";
  const hasSample = Boolean(publicSample({
    sample_pdf_url: kit.sample_pdf_url || "",
    exam_id: kit.exam_id || undefined,
    is_active: kit.is_active,
  }));
  const hasMock = Boolean(
    kit.demo_html_mock_enabled !== false &&
    typeof kit.demo_html_mock_url === "string" &&
    /^(\/|https?:\/\/)/i.test(kit.demo_html_mock_url.trim())
  );
  const cta = hasSample && hasMock
    ? "Free sample PDF & mock preview"
    : hasSample
      ? "Free sample PDF included"
      : hasMock
        ? "Free mock test preview"
        : "View the study kit on Arkado";
  for (const detail of [...details, cta]) {
    if (detail && description.length + detail.length + 2 <= 155) description += " " + detail + ".";
  }
  return { title, description };
}
