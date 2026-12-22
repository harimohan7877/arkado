import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { completePhonePeOrder } from "@/lib/order-completion";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const reply = (state: string, status: number) =>
    NextResponse.json({ state }, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!(await verifyAdminSession(req))) return reply("UNAUTHORIZED", 401);
  if (req.headers.get("origin") !== req.nextUrl.origin) return reply("FORBIDDEN", 403);
  const { id } = await params;
  if (!/^ARK-[0-9]{4}-[A-Z0-9]{8}$/.test(id)) return reply("INVALID", 400);
  try {
    const result = await completePhonePeOrder(id, { requirePrimary: true });
    if (!result.ok || result.state === "UNKNOWN") return reply("UNCONFIRMED", 503);
    // The refreshed admin list, not a gateway result, is the delivery receipt.
    return reply(result.state, 200);
  } catch {
    return reply("UNCONFIRMED", 503);
  }
}
