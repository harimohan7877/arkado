// Cap only structured data. Preserve graphemes and the final kit type/count.
const segments = new Intl.Segmenter("hi", { granularity: "grapheme" });
export function structuredName(value: string) {
  const title = value.replace(/\s+/gu, " ").trim();
  if (title.length <= 150) return title;
  const tail = title.slice(-54).replace(/^\S*\s*/u, "");
  const suffix = tail ? " … " + tail : "…";
  let head = "";
  for (const { segment } of segments.segment(title)) {
    if (head.length + segment.length + suffix.length > 150) break;
    head += segment;
  }
  const boundary = head.lastIndexOf(" ");
  return (boundary > head.length * 0.7 ? head.slice(0, boundary) : head.trimEnd()) + suffix;
}

export function structuredJson(data: object) {
  return JSON.stringify(data, (key, value) =>
    key === "name" && typeof value === "string" ? structuredName(value) : value
  ).replace(/</g, "\\u003c");
}
