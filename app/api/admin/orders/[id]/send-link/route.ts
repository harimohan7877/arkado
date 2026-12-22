import { commerceEvent } from "@/lib/commerce-events";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getStoreData } from "@/lib/store-data";
import { supabaseAdmin, isUUID } from "@/lib/supabase";
import { canTransitionOrderStatus } from "@/lib/checkout";
import { deliverOrder, isRealDriveLink, findMissingKitTitles } from "@/lib/deliver-order";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Admin send-link — the manual-delivery step of the PhonePe flow.
 *
 * For a PAID order whose Drive link is pending (delivery_status
 * `pending_link`): the admin pastes the Drive link, this saves it on the
 * order and sends the delivery email at once (deliverOrder).
 *
 * Resend mode (`{ resend: true }`) re-sends the delivery email for an
 * already-delivered order without changing its state.
 *
 * Never sends links for unpaid or failed orders.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdminSession(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    let body: { drive_url?: string; resend?: boolean } = {};
    try {
      body = await req.json();
    } catch {}
    const isResend = body.resend === true;
    const pastedUrl = String(body.drive_url || "").trim();
    if (
      pastedUrl &&
      (!isRealDriveLink(pastedUrl) ||
        !/^https:\/\/drive\.google\.com\/(?:file\/d\/|drive\/(?:u\/\d+\/)?folders\/|open\?id=)[\w-]+/i.test(
          pastedUrl
        ))
    ) {
      return NextResponse.json(
        { error: "Enter a Google Drive file or folder link." },
        { status: 400 }
      );
    }

    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id))
      return NextResponse.json({ error: "Invalid order" }, { status: 400 });
    const column = isUUID(id) ? "id" : "razorpay_order_id";
    const { data: row, error } = await supabaseAdmin
      .from("marketplace_orders")
      .select("*")
      .eq(column, id)
      .maybeSingle();
    if (error || !row)
      return NextResponse.json({ error: "Live order unavailable" }, { status: 409 });
    const order = { ...row, order_id: row.razorpay_order_id || row.id, course_id: row.product_id };
    if (!Array.isArray(order.items) || !order.items.length) {
      const backup = await getStoreData<Array<{ order_id: string; items?: unknown[] }>>(
        "orders",
        "data/orders.json",
        []
      );
      order.items = backup.find((o) => o.order_id === order.order_id)?.items ?? [];
    }

    const payStatus = (order.payment_status || "pending").toLowerCase();
    const delStatus = (order.delivery_status || order.status || "pending").toLowerCase();

    // State guard: never send links for unpaid/failed orders. Resend
    // requires a delivered order; sending requires a paid order that can
    // still move to delivered (pending or pending_link).
    if (isResend) {
      if (payStatus !== "paid" || delStatus !== "delivered") {
        return NextResponse.json(
          {
            success: false,
            error: `Cannot re-send email: order is not delivered (payment: ${order.payment_status || "pending"}, delivery: ${order.delivery_status || "pending"}).`,
          },
          { status: 409 }
        );
      }
    } else {
      if (payStatus !== "paid") {
        return NextResponse.json(
          {
            success: false,
            error: `Cannot send the link: order is not paid (payment: ${order.payment_status || "pending"}).`,
          },
          { status: 409 }
        );
      }
      if (delStatus !== "pending_link" || !canTransitionOrderStatus(delStatus, "delivered")) {
        return NextResponse.json(
          {
            success: false,
            error: `Order cannot be delivered from its current state (delivery: ${order.delivery_status || "pending"}).`,
          },
          { status: 409 }
        );
      }
    }

    const missing = findMissingKitTitles(order, []);
    const saved = isRealDriveLink(order.drive_url) ? String(order.drive_url).trim() : "";
    const effectiveDriveUrl = isResend ? saved : pastedUrl;
    if ((!order.items.length || missing.length) && !effectiveDriveUrl) {
      return NextResponse.json(
        { error: "Check the missing kits and provide a complete Drive link before sending." },
        { status: 409 }
      );
    }

    const recipientEmail = (order.customer_email || order.email || "").trim();
    if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      return NextResponse.json(
        { error: "Order does not have a valid customer email address." },
        { status: 400 }
      );
    }

    // Only one operator can start the initial delivery. Keep an ambiguous
    // interruption in processing for manual review instead of auto-resending.
    if (!isResend) {
      const { data, error: claimError } = await supabaseAdmin
        .from("marketplace_orders")
        .update({ delivery_status: "processing", ...(pastedUrl ? { drive_url: pastedUrl } : {}) })
        .eq(column, id)
        .eq("payment_status", "paid")
        .eq("delivery_status", "pending_link")
        .select("id");
      if (claimError || data?.length !== 1) {
        return NextResponse.json(
          { error: "Delivery could not be reserved. Refresh the order." },
          { status: 409 }
        );
      }
    }
    const delivery = await deliverOrder(order, {
      customDriveUrl: effectiveDriveUrl || undefined,
      resend: isResend,
    });

    if (!delivery.ok) {
      if (!isResend && delivery.status !== 503) {
        const { error: restoreError } = await supabaseAdmin
          .from("marketplace_orders")
          .update({ delivery_status: "pending_link" })
          .eq(column, id)
          .eq("delivery_status", "processing");
        if (restoreError) commerceEvent("order_write_failed", "order_update");
      }
      if (delivery.status >= 500 && delivery.status !== 503) commerceEvent("delivery_email_failed", "smtp", delivery.status);
      return NextResponse.json(
        { success: false, error: delivery.error },
        { status: delivery.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: isResend
        ? `Course notes re-sent to ${recipientEmail}`
        : `Course notes successfully sent to ${recipientEmail}`,
      messageId: delivery.messageId,
    });
  } catch {
    commerceEvent("delivery_email_failed", "smtp", 500);
    return NextResponse.json(
      {
        success: false,
        error: "Delivery could not be confirmed. Check the order before retrying.",
      },
      { status: 500 }
    );
  }
}
