import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { isUUID, supabaseAdmin } from "@/lib/supabase";

// Notes must never write an old payment or delivery state back to the order.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdminSession(req)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (
    !/^[a-zA-Z0-9_-]{1,80}$/.test(id) ||
    typeof body?.admin_note !== "string" ||
    Object.keys(body).length !== 1 ||
    body.admin_note.length > 500
  ) {
    return NextResponse.json({ error: "Only an internal note can be edited." }, { status: 400 });
  }
  const { data, error } = await supabaseAdmin
    .from("marketplace_orders")
    .update({ admin_note: body.admin_note })
    .eq(isUUID(id) ? "id" : "razorpay_order_id", id)
    .select("id");
  if (error || !data?.length)
    return NextResponse.json({ error: "Note was not saved." }, { status: 503 });
  return NextResponse.json({ success: true });
}
