export function archivedTest(row: Record<string,unknown>) {
  return Boolean(row.test_archived_at && !row.razorpay_payment_id && !row.gateway_transaction_id &&
    !row.transaction_id && row.delivery_status === "pending" &&
    (row.payment_status === "pending" || row.payment_status === "failed"));
}
export function archiveRequest(value:unknown) {
  if (!value || typeof value !== "object") return;
  const {ids, action}=value as Record<string,unknown>;
  if(Object.keys(value).length!==2 || !Array.isArray(ids) || !ids.length || ids.length>25 ||
    ids.some(id=>typeof id!=="string" || !/^ARK-\d{4}-[A-Z0-9]{8}$/.test(id)) ||
    new Set(ids).size!==ids.length || (action!=="archive" && action!=="restore")) return;
  return {ids:ids as string[],action};
}
