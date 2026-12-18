export const KIT_PAGE_SIZE = 24;

export function paginationNumbers(
  current: number,
  total: number
): (number | "start-gap" | "end-gap")[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, 4, "end-gap", total];
  if (current >= total - 2) return [1, "start-gap", total - 3, total - 2, total - 1, total];
  return [1, "start-gap", current - 1, current, current + 1, "end-gap", total];
}

export function kitPageHref(query: string, page: number, filters = "") {
  const params = new URLSearchParams(filters);
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  return "/search" + (params.size ? "?" + params : "") + "#kits";
}
