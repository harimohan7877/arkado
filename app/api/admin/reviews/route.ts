import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";

const reply = (data: unknown,status=200) => NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});

export async function GET(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return reply(null,401);
  if (process.env.ARKADO_REVIEWS_ENABLED !== "true") return reply(null,404);
  const status = req.nextUrl.searchParams.get("status") || "pending";
  if (!["pending","published","rejected"].includes(status)) return reply(null,400);
  const page = Number(req.nextUrl.searchParams.get("page") || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) return reply(null,400);
  const {data,error} = await supabaseAdmin.from("kit_reviews")
    .select("id,kit_id,rating,body,created_at").eq("status",status)
    .order("created_at",{ascending: status==="pending"}).order("id").range((page-1)*25,page*25-1);
  return error ? reply(null,503) : reply(data);
}

export async function POST(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return reply(null,401);
  if (process.env.ARKADO_REVIEWS_ENABLED !== "true") return reply(null,404);
  if (req.headers.get("content-type") !== "application/json" ||
      req.headers.get("origin") !== req.nextUrl.origin) return reply(null,403);
  const {id,status,previous} = (await req.json().catch(()=>null)) ?? {};
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) ||
      !["published","rejected"].includes(status) ||
      !["pending","published","rejected"].includes(previous) || previous===status) return reply(null,400);
  const {data,error} = await supabaseAdmin.from("kit_reviews").update({status})
    .eq("id",id).eq("status",previous).select("id").maybeSingle();
  return error ? reply(null,503) : data ? reply({ok:true}) : reply(null,409);
}
