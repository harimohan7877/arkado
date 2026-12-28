import {it,vi,expect} from "vitest";
import {NextRequest} from "next/server";
import {POST} from "@/app/api/admin/orders/test-archive/route";
const mocks=vi.hoisted(()=>({auth:vi.fn(),from:vi.fn()}));
vi.mock("@/lib/admin-auth",()=>({verifyAdminSession:mocks.auth}));
vi.mock("@/lib/supabase",()=>({supabaseAdmin:{from:mocks.from}}));
const body={action:"archive",ids:["ARK-2026-ABCDEFGH"]};
const request=(input:object)=>new NextRequest("https://www.arkado.store/api/admin/orders/test-archive",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)
});
it("rejects anonymous requests and never accepts arbitrary updates",async()=>{
  mocks.auth.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  expect((await POST(request(body))).status).toBe(401);
  expect((await POST(request({...body,payment_status:"paid"}))).status).toBe(400);
  expect(mocks.from).not.toHaveBeenCalled();
});
it("rechecks the gateway state on the write and reports skipped records",async()=>{
  mocks.auth.mockResolvedValue(true);
  const chain={update:vi.fn().mockReturnThis(),in:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),
    or:vi.fn().mockReturnThis(),is:vi.fn().mockReturnThis(),not:vi.fn().mockReturnThis(),
    select:vi.fn().mockResolvedValue({data:[]})};
  mocks.from.mockReturnValue(chain);
  expect(await (await POST(request(body))).json()).toEqual({changed:0,skipped:1});
  expect(chain.in).toHaveBeenCalledWith("payment_status",["pending","failed"]);
  expect(chain.eq).toHaveBeenCalledWith("delivery_status","pending");
  expect(chain.or).toHaveBeenCalledWith('razorpay_payment_id.is.null,razorpay_payment_id.eq.""');
  expect(chain.update).toHaveBeenCalledWith({test_archived_at:expect.any(String)});
  await POST(request({...body,action:"restore"}));
  expect(chain.update).toHaveBeenLastCalledWith({test_archived_at:null});
});
