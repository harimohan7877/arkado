import { alertMuse } from "@/lib/muse-kits";
import { commerceEvent } from "@/lib/commerce-events";
/**
 * PhonePe order completion — the single place that turns a proven PhonePe
 * payment into a delivered order.
 *
 * Used by: the PhonePe webhook (server-to-server, primary), the status
 * route (success page + track-order re-check), and the admin send-link
 * flow indirectly (via deliverOrder).
 *
 * Rules:
 * - Payment truth comes ONLY from PhonePe's Order Status API — never from
 *   the browser redirect or the webhook payload alone. The webhook is the
 *   trigger; the status API is the verdict.
 * - Idempotent: a paid order is never emailed twice. Re-running completion
 *   on a paid order just returns its current delivery state.
 * - Delivery runs exactly once: before any email, deliverPaidOrder takes
 *   an atomic claim (claimDelivery) — a conditional Supabase update that
 *   only one concurrent runner (webhook vs status check) can win.
 * - If the kits' Drive links exist, delivery is instant (deliverOrder:
 *   email + delivered status). If NO link exists for any kit, the order
 *   becomes `pending_link` and the customer gets the "within 1 hour"
 *   email instead — the admin adds the link from Orders → Link Pending.
 */

import { getStoreData, setStoreData } from "@/lib/store-data";
import { supabaseAdmin, buildOrderQueryFilter } from "@/lib/supabase";
import { getPhonePeOrderStatus, rupeesToPaisa } from "@/lib/phonepe";
import {
  deliverOrder,
  findMissingKitTitles,
  normalizeGatewayRows,
  deliveryCatalog,
  resolveDeliverableKits,
  sendPendingLinkEmail,
  type DeliverableKit,
  type NormalizedOrder,
} from "@/lib/deliver-order";
import { notifyAdminNewOrder } from "@/lib/notify";

export interface CompletionResult {
  unavailable?: boolean;
  ok: boolean;
  state: "COMPLETED" | "FAILED" | "PENDING" | "UNKNOWN";
  orderId: string;
  alreadyPaid?: boolean;
  pendingLink?: boolean;
  deliveredItems?: DeliverableKit[];
  transactionId?: string;
  error?: string;
}

function readOrders() {
  return getStoreData<any[]>("orders", "data/orders.json", []);
}

function writeOrders(data: unknown[]) {
  return setStoreData("orders", "data/orders.json", data);
}

/** Load the order by merchant order id — Supabase first, JSON backup. */
async function loadOrder(
  merchantOrderId: string, recovery = false
): Promise<{ order: NormalizedOrder; fromSupabase: boolean } | { unavailable: boolean }> {
  let unavailable = false;
  try {
    const { data: rows, error, status } = await supabaseAdmin
      .from("marketplace_orders")
      .select("*")
      .eq("razorpay_order_id", merchantOrderId);
    if (error) {
      unavailable = true;
      commerceEvent("order_lookup_failed", "order_lookup", status);
    }
    if (Array.isArray(rows) && rows.length > 0) {
      // An automated run must never fall through to a backup inventory.
      if (recovery && (rows.length !== 1 || rows[0].razorpay_order_id !== merchantOrderId ||
          !Array.isArray(rows[0].items) || !rows[0].items.length ||
          !Number.isFinite(Number(rows[0].amount)) || Number(rows[0].amount)<1)) {
        return {unavailable:true};
      }
      // On older schemas the validated bundle/cart lives only in the backup.
      if (!Object.hasOwn(rows[0], "items")) {
        const backup = (await readOrders()).find(o => (o.order_id || o.id) === merchantOrderId);
        if (Array.isArray(backup?.items) && backup.items.length) {
          rows[0] = { ...rows[0], items: backup.items };
        }
      }
      const courses = Array.isArray(rows[0]?.items) && rows[0].items.length
        ? [] : await getStoreData<any[]>("courses", "data/courses.json", []);
      return { order: normalizeGatewayRows(rows, courses), fromSupabase: true };
    }
  } catch {
    unavailable = true;
    commerceEvent("order_lookup_failed", "order_lookup");
  }

  if (recovery) return {unavailable:true};
  try {
    const orders = await readOrders();
    const found = orders.find(
      (o: Record<string, unknown>) =>
        o.order_id === merchantOrderId || o.id === merchantOrderId
    );
    if (found) {
      return { order: found as NormalizedOrder, fromSupabase: false };
    }
  } catch {
    unavailable = true;
    commerceEvent("order_lookup_failed", "order_lookup");
  }

  return { unavailable };
}

/** Write payment/delivery fields to both stores (best-effort per store). */
async function syncOrderState(
  orderId: string,
  patch: Record<string, unknown>
): Promise<void> {
  try {
    const orders = await readOrders();
    const idx = orders.findIndex(
      (o: Record<string, unknown>) => o.order_id === orderId || o.id === orderId
    );
    if (idx !== -1) {
      orders[idx] = {
        ...orders[idx],
        ...patch,
        updated_at: new Date().toISOString(),
      };
      await writeOrders(orders);
    }
  } catch {
    commerceEvent("order_write_failed", "order_update");
  }

  try {
    // `transaction_id` is a JSON-store field only — the Supabase column
    // is named razorpay_payment_id (legacy). Sending it would fail the
    // whole update, so strip it for the Supabase write.
    const { transaction_id: _jsonOnlyTxnId, ...sbPatch } = patch;
    const { error, status } = await supabaseAdmin
      .from("marketplace_orders")
      .update(sbPatch)
      .or(buildOrderQueryFilter(orderId));
    if (error) commerceEvent("order_write_failed", "order_update", status);
  } catch {
    commerceEvent("order_write_failed", "order_update");
  }
}

/** Reserve the delivery before contacting SMTP without claiming it was sent.
 * A row left processing after an ambiguous interruption requires manual
 * reconciliation; automatically resending could email the same kit twice.
 */
export async function claimDelivery(
  orderId: string,
  fromSupabase: boolean,
  client: typeof supabaseAdmin = supabaseAdmin
): Promise<{ claimed: boolean; error?: string }> {
  if (!fromSupabase) {
    // JSON-only order (Supabase lookup failed): there are no rows to
    // claim atomically. The in-memory delivered guards still apply; the
    // residual race for this rare path is documented, not hidden.
    return { claimed: true };
  }
  try {
    const { data, error } = await client
      .from("marketplace_orders")
      .update({ delivery_status: "processing" })
      .or(buildOrderQueryFilter(orderId))
      .in("delivery_status", ["pending", "approved"])
      .select("razorpay_order_id");
    if (error) {
      return { claimed: false, error: error.message };
    }
    if (!data || data.length === 0) {
      return { claimed: false };
    }
    return { claimed: true };
  } catch (err) {
    return {
      claimed: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Deliver a paid order: instant email when links exist, else pending_link. */
async function deliverPaidOrder(
  order: NormalizedOrder,
  fromSupabase: boolean
): Promise<{
  pendingLink: boolean;
  deliveredItems: DeliverableKit[];
  claimError?: string;
}> {
  const orderId = String(order.order_id || order.id || "");

  // Reserve the send; only deliverOrder may mark it delivered after SMTP acceptance.
  const claim = await claimDelivery(orderId, fromSupabase);
  if (!claim.claimed) {
    if (claim.error) {
      commerceEvent("delivery_claim_failed", "claim");
      return { pendingLink: true, deliveredItems: [], claimError: claim.error };
    }
    // Lost the race — another runner owns delivery (or finished it).
    // Reload and report the current state; send NOTHING here.
    const fresh = await loadOrder(orderId);
    if ("order" in fresh) {
      const freshDel = String(
        fresh.order.delivery_status || fresh.order.status || "pending"
      ).toLowerCase();
      if (freshDel === "delivered") {
        const courses = await deliveryCatalog(fresh.order);
        const kits = resolveDeliverableKits(
          fresh.order,
          courses,
          String(fresh.order.drive_url || "")
        );
        return { pendingLink: false, deliveredItems: kits };
      }
      if (freshDel === "pending_link") {
        return { pendingLink: true, deliveredItems: [] };
      }
    }
    return { pendingLink: true, deliveredItems: [] };
  }

  // Only the delivery claim owner alerts the merchant. Start both emails
  // independently and keep the request alive until the admin alert settles.
  const alert = notifyAdminNewOrder({
    order_id: orderId,
    name: String(order.customer_name || order.name || "Student"),
    email: String(order.customer_email || order.email || ""),
    phone: String(order.customer_phone || order.phone || ""),
    course_title: String(order.course_title || "Course Bundle"),
    amount: Number(order.amount) || 0,
    transaction_id: String(order.transaction_id || order.razorpay_payment_id || ""),
  }).catch(() => false);
  try {
    return await sendClaimedOrder(order);
  } finally {
    commerceEvent((await alert) ? "admin_email_accepted" : "admin_email_failed", "admin_smtp");
  }
}

async function sendClaimedOrder(order: NormalizedOrder) {
  const courses = await deliveryCatalog(order);
  const kits = resolveDeliverableKits(order, courses, String(order.drive_url || ""));

  // Partial bundle: some kits linked, some not. Never deliver half a
  // bundle and mark it delivered — same 1-hour promise as no links.
  const missingKitTitles = findMissingKitTitles(order, courses);
  if (kits.length > 0 && missingKitTitles.length > 0) {
    console.warn(
      "[order-completion] Partial bundle — holding for missing kits"
    );
    await syncOrderState(String(order.order_id || order.id || ""), {
      payment_status: "paid",
      delivery_status: "pending_link",
    });
    const [mailed] = await Promise.all([sendPendingLinkEmail(order), alertMuse(String(order.order_id || order.id || ""))]);
    if (!mailed.ok) {
      commerceEvent("delivery_email_failed", "pending_link_email", mailed.status);
    }
    return { pendingLink: true, deliveredItems: [] };
  }

  if (kits.length > 0) {
    const delivery = await deliverOrder(order);
    if (!delivery.ok) {
      if (delivery.status === 503) {
        // SMTP already accepted the message. Do not offer a duplicate send.
        return {pendingLink:true, deliveredItems:kits, claimError:"Delivery confirmation unavailable"};
      }
      // Payment is proven — a failed email must NOT un-pay the order.
      // Mark it pending_link so the admin sees it and can re-send.
      commerceEvent("delivery_email_failed", "smtp", delivery.status);
      await syncOrderState(String(order.order_id || order.id || ""), {
        payment_status: "paid",
        delivery_status: "pending_link",
      });
      return { pendingLink: true, deliveredItems: kits };
    }
    return { pendingLink: false, deliveredItems: delivery.kits };
  }

  // Paid, but no Drive link exists for any kit yet — the 1-hour promise.
  await syncOrderState(String(order.order_id || order.id || ""), {
    payment_status: "paid",
    delivery_status: "pending_link",
  });
  const [mailed] = await Promise.all([sendPendingLinkEmail(order), alertMuse(String(order.order_id || order.id || ""))]);
  if (!mailed.ok) {
    commerceEvent("delivery_email_failed", "pending_link_email", mailed.status);
  }
  return { pendingLink: true, deliveredItems: [] };
}

export async function completePhonePeOrder(
  merchantOrderId: string,
  options: { requirePrimary?: boolean; recovery?: boolean } = {}
): Promise<CompletionResult> {
  const loaded = await loadOrder(merchantOrderId,options.recovery);
  if (!("order" in loaded)) {
    return {
      ok: false,
      state: "UNKNOWN",
      orderId: merchantOrderId,
      error: loaded.unavailable ? "Order lookup is temporarily unavailable. Please try again." : "Order not found.",
      ...(loaded.unavailable ? { unavailable: true } : {}),
    };
  }

  const { order, fromSupabase } = loaded;
  if (!fromSupabase && (options.requirePrimary || order.delivery_status !== "delivered" || order.payment_status !== "paid")) {
    return {ok:false,state:"UNKNOWN",orderId:merchantOrderId,unavailable:true};
  }
  const orderId = String(order.order_id || order.id || merchantOrderId);
  const payStatus = String(order.payment_status || "pending").toLowerCase();
  const delStatus = String(order.delivery_status || order.status || "pending").toLowerCase();

  if (options.recovery && (delStatus !== "pending" || !["paid","pending"].includes(payStatus))) {
    return {ok:true,state:"PENDING",orderId};
  }

  // Already paid — idempotent: just report the current delivery state.
  if (!["pending","failed","paid"].includes(payStatus) ||
      !["pending","approved","processing","pending_link","delivered"].includes(delStatus)) {
    return {ok:false,state:"UNKNOWN",orderId,error:"Order requires manual review."};
  }
  if (payStatus === "paid" && !options.recovery) {
    if (delStatus === "delivered") {
      const courses = await deliveryCatalog(order);
      const kits = resolveDeliverableKits(order, courses, String(order.drive_url || ""));
      return {
        ok: true,
        state: "COMPLETED",
        orderId,
        alreadyPaid: true,
        deliveredItems: kits,
      };
    }
    if (delStatus === "pending_link" || delStatus === "processing") {
      return {
        ok: true,
        state: "COMPLETED",
        orderId,
        alreadyPaid: true,
        pendingLink: true,
      };
    }
    // Paid but delivery never ran (e.g. email failed mid-flight) — run it now.
    const done = await deliverPaidOrder(order, fromSupabase);
    if (done.claimError) {
      return { ok: false, state: "UNKNOWN", orderId, error: "Delivery verification is temporarily unavailable." };
    }
    return {
      ok: true,
      state: "COMPLETED",
      orderId,
      alreadyPaid: true,
      pendingLink: done.pendingLink,
      deliveredItems: done.deliveredItems,
    };
  }

  // Not paid yet — ask PhonePe (the only truth).
  let status;
  try {
    status = await getPhonePeOrderStatus(merchantOrderId);
  } catch {
    commerceEvent("payment_check_failed", "phonepe");
    return {
      ok: false,
      state: "UNKNOWN",
      orderId,
      error: "Could not confirm the payment with PhonePe. Please try again in a moment.",
    };
  }

  if (status.merchantOrderId && status.merchantOrderId !== merchantOrderId) {
    commerceEvent("payment_check_failed", "phonepe");
    return {ok:false,state:"UNKNOWN",orderId};
  }
  if (status.state === "FAILED") {
    // A delayed FAILED observation must never undo a simultaneous completion.
    if (payStatus === "paid") return {ok:false,state:"UNKNOWN",orderId};
    const failed = await supabaseAdmin.from("marketplace_orders")
      .update({payment_status:"failed"}).eq("razorpay_order_id",orderId)
      .eq("payment_status","pending").eq("delivery_status","pending").select("id");
    if (failed.error || !failed.data?.length) return {ok:false,state:"UNKNOWN",orderId};
    return { ok: true, state: "FAILED", orderId };
  }

  if (status.state !== "COMPLETED") {
    return { ok: true, state: "PENDING", orderId };
  }

  const expectedPaisa = rupeesToPaisa(Number(order.amount));
  if (!Number.isSafeInteger(expectedPaisa) || expectedPaisa <= 0 ||
      !Number.isSafeInteger(status.amount) || status.amount !== expectedPaisa) {
    commerceEvent("payment_check_failed", "phonepe");
    return {
      ok: false,
      state: "UNKNOWN",
      orderId,
      error: "Payment details could not be matched with this order. Please contact support before retrying payment.",
    };
  }

  commerceEvent("payment_checked", "phonepe");
  // COMPLETED — record the payment, then deliver.
  // transaction_id is for the JSON store (admin reads it from there);
  // Supabase keeps the legacy razorpay_payment_id column (stripped
  // inside syncOrderState so its update can't fail on the extra key).
  if (options.recovery) {
    // Reserve only the matching pending order. Do not overwrite a newer state.
    const saved = await supabaseAdmin.from("marketplace_orders")
      .update({payment_status:"paid", ...(status.transactionId ? {razorpay_payment_id:status.transactionId} : {})})
      .eq("razorpay_order_id",orderId).eq("amount",Number(order.amount))
      .eq("payment_status",payStatus).eq("delivery_status","pending").select("id");
    if (saved.error || saved.data?.length !== 1) return {ok:false,state:"UNKNOWN",orderId};
  } else await syncOrderState(orderId, {
    payment_status: "paid",
    ...(status.transactionId
      ? {
          razorpay_payment_id: status.transactionId,
          transaction_id: status.transactionId,
        }
      : {}),
  });

  const done = await deliverPaidOrder(
    {
      ...order,
      transaction_id: status.transactionId,
      payment_status: "paid",
    },
    fromSupabase
  );
  if (done.claimError) {
    return { ok: false, state: "UNKNOWN", orderId, error: "Delivery verification is temporarily unavailable." };
  }
  return {
    ok: true,
    state: "COMPLETED",
    orderId,
    pendingLink: done.pendingLink,
    deliveredItems: done.deliveredItems,
    transactionId: status.transactionId,
  };
}
