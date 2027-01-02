import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { purchased, reviewInput, validKit } from "@/lib/kit-reviews";

const fail = (status: number) => NextResponse.json({ok:false}, {status,headers:{"Cache-Control":"no-store"}});
const attempts = new Map<string,number>();

export async function GET(req: NextRequest) {
  if (process.env.ARKADO_REVIEWS_ENABLED !== "true") return fail(404);
  const kit = req.nextUrl.searchParams.get("kit");
  if (!validKit(kit)) return fail(400);
  const {data,error} = await supabaseAdmin.from("kit_reviews")
    .select("rating,body,created_at").eq("kit_id",kit).eq("status","published")
    .order("created_at",{ascending:false}).limit(10);
  if (error) return fail(503);
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" },
  });
}

export async function POST(req: NextRequest) {
  if (process.env.ARKADO_REVIEWS_ENABLED !== "true") return fail(404);
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return fail(401);
  if (Number(req.headers.get("content-length")) > 4096) return fail(413);
  const input = reviewInput(await req.json().catch(()=>null));
  if (!input) return fail(400);
  const {data:{user}, error} = await supabaseAdmin.auth.getUser(auth.slice(7));
  if (error || !user?.email_confirmed_at || !user.email) return fail(401);
  const now = Date.now();
  if ((attempts.get(user.id) ?? 0) > now) return fail(429);
  if (attempts.size >= 2000) attempts.clear();
  attempts.set(user.id,now+5000);
  const purchase = await supabaseAdmin.from("marketplace_orders")
    .select("user_id,customer_email,payment_status,delivery_status,product_id,items")
    .eq("razorpay_order_id",input.order).maybeSingle();
  if (purchase.error) return fail(503);
  if (!purchase.data || !purchased(purchase.data,user,input.kit)) return fail(403);
  const result = await supabaseAdmin.from("kit_reviews").insert({
    buyer_id:user.id, merchant_order_id:input.order, kit_id:input.kit,
    body:input.body, rating:input.rating, status:"pending",
  });
  if (result.error) return fail(result.error.code==="23505" ? 409 : 503);
  return NextResponse.json({ok:true},{status:201});
}
