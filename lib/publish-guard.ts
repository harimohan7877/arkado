// Admin creation only. Reuse loaded rows without a second catalog read.
type Candidate = {
  title?: unknown; exam_id?: unknown; cbt_paper_code?: unknown; language?: unknown;
  cover_image?: unknown; sample_pdf_url?: unknown; drive_url?: unknown;
  demo_html_mock_url?: unknown; demo_html_mock_enabled?: unknown;
};
function normalized(value: unknown) {
  return String(value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

function fileIdentity(value: unknown) {
  if (typeof value !== "string") return;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return;
    if (/^(www\.)?drive\.google\.com$/.test(u.hostname)) {
      const id = u.pathname.match(/\/(?:d|folders)\/([\w-]+)/)?.[1] ||
        (/^\/(?:open|uc)$/.test(u.pathname) && u.searchParams.get("id"));
      return id ? "drive:" + id : undefined;
    }
    return u.pathname !== "/" ? u.origin + u.pathname : undefined;
  } catch {
    return;
  }
}

export function publishError(kit: Candidate) {
  if (typeof kit.title !== "string" || !kit.title.trim()) return "Enter a valid kit title.";
  if (!["string","number"].includes(typeof kit.exam_id) || !normalized(kit.exam_id))
    return "Select an exam before publishing this kit.";
  const paid = fileIdentity(kit.drive_url);
  const preview = fileIdentity(kit.sample_pdf_url);
  if (normalized(kit.drive_url) && !paid)
    return "Check the delivery link or leave it empty for manual preparation.";
  if (normalized(kit.sample_pdf_url) && !preview)
    return "Check the public sample link or leave it empty.";
  if (paid && paid === preview) return "The public sample and paid material must be separate files.";
}

export function publishWarnings(kit: Candidate, existing: Candidate[], uploads: {cover?: boolean; demo?: boolean} = {}) {
  const warnings: string[] = [];
  const exam = normalized(kit.exam_id);
  const title = normalized(kit.title);
  if (existing.some(row => normalized(row.exam_id) === exam && normalized(row.title) === title &&
    normalized(row.cbt_paper_code) === normalized(kit.cbt_paper_code) &&
    normalized(row.language) === normalized(kit.language)))
    warnings.push("इसी परीक्षा, पेपर और भाषा में इसी नाम की किट पहले से है।");
  if (!uploads.cover && !normalized(kit.cover_image)) warnings.push("कवर नहीं जोड़ा गया है।");
  if (!normalized(kit.sample_pdf_url)) warnings.push("सैंपल PDF नहीं जोड़ी गई है।");
  if (kit.demo_html_mock_enabled && !uploads.demo && !normalized(kit.demo_html_mock_url))
    warnings.push("किट का CBT लिंक खाली है। साझा पेपर की मैपिंग जाँचें।");
  if (!normalized(kit.drive_url)) warnings.push("डिलीवरी लिंक खाली है। भुगतान के बाद किट तैयार करनी होगी।");
  return warnings;
}

export function confirmNewKit(kit: Candidate, existing: Candidate[], uploads?: {cover?: boolean; demo?: boolean}) {
  const error = publishError(kit);
  if (error) {
    window.alert(error);
    return false;
  }
  const warnings = publishWarnings(kit, existing, uploads);
  return !warnings.length || window.confirm(warnings.join("\n") + "\n\nफिर भी किट लाइव करें?");
}
