type CommerceEvent =
  | "checkout_started" | "checkout_failed" | "payment_checked"
  | "payment_check_failed" | "webhook_rejected" | "webhook_retry"
  | "admin_email_accepted" | "admin_email_failed"
  | "delivery_email_accepted" | "delivery_email_failed"
  | "delivery_claim_failed" | "order_lookup_failed" | "order_write_failed"
  | "catalog_read_failed";

type Stage =
  | "create_order" | "persist_order" | "phonepe" | "callback"
  | "order_lookup" | "order_update" | "claim" | "smtp"
  | "admin_smtp" | "pending_link_email" | "public_catalog" | "primary_catalog";

export function commerceEvent(event: CommerceEvent, stage: Stage, status?: unknown) {
  // Only fixed event names, fixed stages and numeric HTTP status enter the log.
  // Never serialize the request, SDK error, order, link or recipient.
  const httpStatus = typeof status === "number" && Number.isInteger(status) &&
    status >= 100 && status <= 599 ? status : undefined;
  const line = JSON.stringify({ component: "arkado_commerce", event, stage, httpStatus });
  if (event.endsWith("_failed") || event === "webhook_retry") console.error(line);
  else if (event === "webhook_rejected") console.warn(line);
  else console.info(line);
}
