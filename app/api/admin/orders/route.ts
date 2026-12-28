import { orderInstant } from "@/lib/order-time";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getStoreData, readKitTitles } from "@/lib/store-data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  if (!(await verifyAdminSession(req)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const source: { primary: boolean } = { primary: false };
  const rawList = await getStoreData<Record<string, any>[]>("orders", "data/orders.json", [], {
    adminOrderView: "list",
    onRead: (info) => {
      source.primary = info.source === "primary";
    },
  });
  const courseTitleMap = source.primary
    ? await readKitTitles(
        rawList.flatMap((order) => {
          const kitId = order.product_id || order.course_id;
          return !order.course_title && typeof kitId === "string" && kitId ? [kitId] : [];
        })
      )
    : new Map<string, string>();

  const normalized = rawList.map((o: Record<string, any>) => {
    const courseId = (o.product_id || o.course_id || "") as string;
    const resolvedTitle = (o.course_title ||
      courseTitleMap.get(courseId) ||
      "Course Bundle") as string;

    return {
      id: (o.razorpay_order_id || o.id || o.order_id || "") as string,
      order_id: (o.razorpay_order_id || o.order_id || o.id || "") as string,
      testArchived: o.testArchived === true,
      db_id: (o.db_id || o.id || "") as string,
      customer_name: (o.customer_name || o.name || "Customer") as string,
      name: (o.customer_name || o.name || "Customer") as string,
      customer_email: (o.customer_email || o.email || "") as string,
      email: (o.customer_email || o.email || "") as string,
      customer_phone: (o.customer_phone || o.phone || "") as string,
      phone: (o.customer_phone || o.phone || "") as string,
      delivery_mode: (o.delivery_mode || "both") as "whatsapp" | "gmail" | "both",
      admin_note: typeof o.admin_note === "string" ? o.admin_note : "",
      delivery_status: o.delivery_status || o.status || "pending",
      status: (o.status || o.delivery_status || "pending") as string,
      payment_status: (o.payment_status === "paid"
        ? "paid"
        : o.payment_status === "failed"
          ? "failed"
          : "pending") as "pending" | "paid" | "failed",
      amount: Number(o.amount) || 0,
      course_id: courseId,
      course_title: resolvedTitle,
      exam_name: (o.exam_name || resolvedTitle) as string,
      utm_source: typeof o.utm_source === "string" ? o.utm_source.slice(0, 80) : undefined,
      transaction_id: (o.razorpay_payment_id || o.transaction_id || "") as string,
      drive_url: (o.drive_url || "") as string,
      items: (o.items || undefined) as
        | Array<{
            id: string;
            title: string;
            price: number;
            drive_url: string;
            bundle_items?: Array<{ id: string; title: string; drive_url: string }>;
          }>
        | undefined,
      created_at: orderInstant(String(o.created_at || new Date().toISOString())),
      ...(o.muse_ack_at ? { muse_ack_at: o.muse_ack_at } : {}),
      updated_at: orderInstant(String(o.updated_at || o.created_at || new Date().toISOString())),
    };
  });

  // Sort newest first
  normalized.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return NextResponse.json(normalized, {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Arkado-Source": source.primary ? "primary" : "fallback",
    },
  });
}
