import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(()=>({from:vi.fn(),getUser:vi.fn(),admin:vi.fn()}));
vi.mock("@/lib/supabase",()=>({supabaseAdmin:{from:mocks.from,auth:{getUser:mocks.getUser}}}));
vi.mock("@/lib/admin-auth",()=>({verifyAdminSession:mocks.admin}));
import {GET,POST} from "@/app/api/reviews/route";
import {POST as moderate} from "@/app/api/admin/reviews/route";

beforeEach(()=>{vi.stubEnv("ARKADO_REVIEWS_ENABLED","true");});
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks();});
const request=()=>new NextRequest("https://www.arkado.store/api/reviews?kit=abc",{
  method:"POST",headers:{"content-type":"application/json",authorization:"Bearer fixture"},
  body:JSON.stringify({kit:"abc",order:"ARK-2026-ABCDEFGH",rating:4,body:"Plenty of questions",status:"published"}),
});
it("publishes no buyer identifiers and requests only approved reviews",async()=>{
  const q={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),
    limit:vi.fn().mockResolvedValue({data:[]})};
  mocks.from.mockReturnValue(q);
  expect((await GET(request())).status).toBe(200);
  expect(q.select).toHaveBeenCalledWith("rating,body,created_at");
  expect(q.eq).toHaveBeenCalledWith("status","published");
  expect(q.eq).toHaveBeenCalledWith("kit_id","abc");
});
it("accepts only a pending review after verified purchase lookup",async()=>{
  mocks.getUser.mockResolvedValue({data:{user:{id:"buyer",email:"a@example.org",email_confirmed_at:"confirmed"}}});
  const insert=vi.fn().mockResolvedValue({error:null});
  mocks.from.mockReturnValueOnce({select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),
    maybeSingle:vi.fn().mockResolvedValue({data:{user_id:"buyer",product_id:"abc",payment_status:"paid",delivery_status:"delivered"}})})
    .mockReturnValueOnce({insert});
  expect((await POST(request())).status).toBe(201);
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({buyer_id:"buyer",status:"pending",kit_id:"abc"}));
});
it("does no database work with reviews off or without an admin session",async()=>{
  vi.stubEnv("ARKADO_REVIEWS_ENABLED","false");
  expect((await GET(request())).status).toBe(404);
  expect((await POST(request())).status).toBe(404);
  mocks.admin.mockResolvedValue(false);
  expect((await moderate(request())).status).toBe(401);
  expect(mocks.from).not.toHaveBeenCalled();
});
