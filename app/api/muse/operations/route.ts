import { museAllowed } from "@/lib/muse-access";
import { timingSafeEqual } from "node:crypto";
import { savedKits } from "@/lib/catalog-snapshot";
import { museToken, customerOf } from "@/lib/muse-kits";
import { supabaseAdmin } from "@/lib/supabase";
import { publicSample } from "@/lib/practice-links";
import { checkedPractice } from "@/lib/free-mocks/r2-index";

const index = new Set(checkedPractice.flatMap(row=>row.exams));
let until=0, calls=0;
function reply(status:number,body:object) {
  return Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}
export async function GET(req:Request) {
  const token=museToken();
  const actual=Buffer.from(req.headers.get("authorization")??"");
  const expected=Buffer.from("Bearer "+token);
  if (!token || actual.length!==expected.length || !timingSafeEqual(actual,expected))
    return reply(401,{error:"Unauthorized"});
  const params=new URL(req.url).searchParams;
  const view=params.get("view")??"catalog";
  if(Date.now()>=until){until=Date.now()+60000;calls=0;}
  if(++calls>20) return reply(429,{error:"Slow down"});
  if ((view !== "catalog" && view !== "queue" && view !== "sales") || !await museAllowed(view))
    return reply(403,{error:"Scope disabled"});
  const page=Number(params.get("page")??1);
  const q=(params.get("q")??"").trim().toLowerCase();
  if(!Number.isInteger(page)||page<1||page>2000||q.length>80) return reply(400,{error:"Invalid filters"});
  console.info("muse_report",{view,page});
  const start=(page-1)*25;
  try {
    if(view==="catalog"){
      const rows=(await savedKits()).filter(k=>k.is_active && (!q ||
        [k.id,k.title,k.exam_id,k.category].some(v=>String(v??"").toLowerCase().includes(q))));
      return reply(200,{source:"snapshot",total:rows.length,page,items:rows.slice(start,start+25).map(k=>({
        id:k.id,title:k.title,exam:k.exam_id,category:k.category,price:k.price,
        sample:!!publicSample(k),indexedExamPreview:index.has(String(k.exam_id)),
        hasCover:!!k.cover_image
      }))});
    }
    if(view==="queue"){
      const {data,error}=await supabaseAdmin.from("marketplace_orders")
        .select("razorpay_order_id,created_at,muse_ack_at,customer_name,customer_email,amount")
        .eq("payment_status","paid").eq("delivery_status","pending_link")
        .order("created_at").order("id").range(start,start+25);
      if(error||!data) throw Error();
      return reply(200,{page,more:data.length>25,items:data.slice(0,25).map(o=>({
        orderId:o.razorpay_order_id,created:o.created_at,acknowledged:!!o.muse_ack_at,
        amountINR:o.amount,customer:customerOf(o)
      }))});
    }
    const day=new Date(Date.now()+19800000).toISOString().slice(0,10);
    const since=new Date(day+"T00:00:00+05:30");
    const {data,error,count}=await supabaseAdmin.from("marketplace_orders")
      .select("amount",{count:"exact"}).eq("payment_status","paid")
      .gte("created_at",since.toISOString()).lt("created_at",new Date(+since+86400000).toISOString()).limit(500);
    if(error||!data||count!==data.length) throw Error();
    return reply(200,{dayIST:day,basis:"paid orders created today",count,
      grossINR:data.reduce((n,o)=>n+Number(o.amount),0)});
  } catch {return reply(503,{error:"Report unavailable"});}
}
