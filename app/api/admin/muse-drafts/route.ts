import type { NextRequest } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return new Response(null, { status: 401 });
  const page = Number(req.nextUrl.searchParams.get("page") ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 2000)
    return new Response(null, { status: 400 });
  const start = (page - 1) * 20;
  const { data, error } = await supabaseAdmin
    .from("arkado_muse_drafts")
    .select("slug,title,summary,exam_id,created_at")
    .order("created_at", { ascending: false })
    .order("slug")
    .range(start, start + 20);
  if (error || !data) return new Response(null, { status: 503 });
  return Response.json(
    { rows: data.slice(0, 20), more: data.length > 20 },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
