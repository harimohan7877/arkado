/** Both legacy and current paid links are server-only. Keep public samples intact. */
export function sanitizePublicCourse<T extends object>(course: T) {
  if (!course || typeof course !== "object") return course;
  const safe = { ...course };
  for (const field of ["drive_url", "file_url", "promo_video_status", "promo_video_url"]) {
    Reflect.deleteProperty(safe, field);
  }
  return safe;
}
