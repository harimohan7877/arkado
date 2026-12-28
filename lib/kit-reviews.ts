export const validKit = (id: unknown): id is string =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(id);

export function reviewInput(data: unknown) {
  if (!data || typeof data !== "object") return;
  const {kit, order, rating, body} = data as Record<string,unknown>;
  if (!validKit(kit) || typeof order !== "string" || !/^ARK-\d{4}-[A-Z0-9]{8}$/.test(order) ||
      typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      typeof body !== "string") return;
  const text = body.trim();
  if (text.length < 10 || text.length > 500) return;
  // Screen common contact details and order IDs before moderation, including pasted formatted digits.
  const screened = text.normalize("NFKC").replace(/\p{Cf}/gu, "");
  if (/@|https?:|www\.|ARK-\d{4}-[A-Z0-9]{8}|(?:\p{Nd}[\s().-]*){10}/iu.test(screened)) return;
  return {kit, order, rating, body:text};
}

type Purchase = {
  payment_status: string; delivery_status: string; customer_email: string;
  user_id?: string | null; product_id?: string; items?: unknown;
};
export function purchased(order: Purchase, user: {id: string; email?: string}, kit: string) {
  if (order.payment_status !== "paid" || order.delivery_status !== "delivered") return false;
  if (order.user_id ? order.user_id !== user.id :
      !user.email || user.email.toLowerCase() !== order.customer_email?.toLowerCase()) return false;
  if (!Array.isArray(order.items) || !order.items.length) return order.product_id === kit;
  return order.items.some(item => Array.isArray(item?.bundle_items) && item.bundle_items.length
    ? item.bundle_items.some((child: {id?:string}) => child?.id === kit)
    : item?.id === kit);
}

// The public endpoint returns up to ten recent reviews, never the all-time count.
export function recentRating(rows: ReadonlyArray<{rating:number}>) {
  if (!rows.length) return null;
  const total = rows.reduce((sum, row) => sum + row.rating, 0);
  return {average: (total / rows.length).toFixed(1), count: rows.length};
}
