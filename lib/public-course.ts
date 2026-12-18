import { checkedDemo } from "./free-mocks/r2-index";

/** Both legacy and current paid links are server-only. Keep public samples intact. */
export function sanitizePublicCourse<T extends object>(course: T) {
  if (!course || typeof course !== "object") return course;
  const safe = { ...course };
  Reflect.deleteProperty(safe, "checked_practice_url");
  for (const field of ["drive_url", "file_url", "promo_video_status", "promo_video_url"]) {
    Reflect.deleteProperty(safe, field);
  }
  const demo = checkedDemo(safe as Record<string, unknown>);
  if (demo && !Reflect.get(safe, "verified_demo_html_mock_url")) {
    Reflect.set(safe, "checked_practice_url", demo);
  }
  return safe;
}
