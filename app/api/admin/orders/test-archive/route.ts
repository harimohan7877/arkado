import {NextRequest,NextResponse} from "next/server";
import {verifyAdminSession} from "@/lib/admin-auth";
import {supabaseAdmin} from "@/lib/supabase";
import {archiveRequest} from "@/lib/test-archive";

export async function POST(req:NextRequest) {
  if(!await verifyAdminSession(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
  if(req.headers.get("content-type")?.split(";")[0]!=="application/json" ||
    req.headers.get("sec-fetch-site")==="cross-site") return new Response(null,{status:403});
  const input=archiveRequest(await req.json().catch(()=>null));
  if(!input) return NextResponse.json({error:"Invalid selection"},{status:400});
  const archive=input.action==="archive";
  // Recheck eligibility at write time, even if a stale tab still shows pending.
  const query=supabaseAdmin.from("marketplace_orders")
    .update({test_archived_at:archive?new Date().toISOString():null})
    .in("razorpay_order_id",input.ids)
    .in("payment_status",["pending","failed"]).eq("delivery_status","pending")
    .or('razorpay_payment_id.is.null,razorpay_payment_id.eq.""');
  const {data,error}=await (archive?query.is("test_archived_at",null):query.not("test_archived_at","is",null))
    .select("id");
  if(error || !data) return NextResponse.json({error:"Update unavailable"},{status:503});
  console.info("admin_test_orders",{action:input.action,count:data.length});
  return NextResponse.json({changed:data.length,skipped:input.ids.length-data.length});
}
