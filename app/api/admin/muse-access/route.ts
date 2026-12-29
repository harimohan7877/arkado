import {NextRequest,NextResponse} from "next/server";
import {verifyAdminSession} from "@/lib/admin-auth";
import {canEnable,managedAccess,readPolicy,scopes,validPolicy} from "@/lib/muse-access";

function reply(status:number,body:object={}) {
  return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}

export async function GET(req:NextRequest) {
  if(!await verifyAdminSession(req)) return reply(401);
  const allowed=scopes.filter(canEnable);
  if(!managedAccess()) return reply(200,{allowed,managed:false});
  try {
    return reply(200,{allowed,managed:true,policy:await readPolicy()});
  } catch { return reply(503); }
}

export async function POST(req:NextRequest) {
  const protocol=process.env.VERCEL==="1"?"https:":req.nextUrl.protocol;
  if(req.headers.get("origin")!==protocol+"//"+(req.headers.get("host")||req.nextUrl.host) ||
    req.headers.get("content-type")?.split(";")[0]!=="application/json") return reply(403);
  if(!await verifyAdminSession(req)) return reply(401);
  if(!managedAccess()) return reply(403);
  const input=await req.json().catch(()=>null);
  const stop=input?.action==="stop" && Object.keys(input).length===1;
  if(!stop && !validPolicy(input)) return reply(400);
  try {
    const current=await readPolicy();
    if(!stop && current.revision!==input.revision) return reply(409);
    if(!stop && scopes.some(s=>input[s] && !current[s] && !canEnable(s))) return reply(403);
    const policy={...(stop?current:input),stopped:stop || input.stopped,revision:current.revision+1};
    const {supabaseAdmin}=await import("@/lib/supabase");
    const {error}=await supabaseAdmin.from("arkado_muse_access").insert(policy);
    if(error) return reply(error.code==="23505"?409:503);
    return reply(200,{managed:true,policy,allowed:scopes.filter(canEnable)});
  } catch {return reply(503);}
}
