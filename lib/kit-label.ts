// Use the published title. Historical slugs may contain outdated quantities.
export function kitLabel(title: string) {
  const parts = title.split(/\s*[:：]\s*/);
  return parts.slice(1).join(": ").trim() || title;
}
