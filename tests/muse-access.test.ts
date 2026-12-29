import {afterEach,it,expect,vi} from "vitest";
import {museAllowed,validPolicy} from "@/lib/muse-access";
import {NextRequest} from "next/server";
import {POST} from "@/app/api/admin/muse-access/route";
const mocks=vi.hoisted(()=>({auth:vi.fn(),single:vi.fn(),insert:vi.fn()}));
vi.mock("@/lib/admin-auth",()=>({verifyAdminSession:mocks.auth}));
vi.mock("@/lib/supabase",()=>({supabaseAdmin:{from:()=>({
  select(){return this;},order(){return this;},limit(){return this;},single:mocks.single,insert:mocks.insert
})}}));
const policy={orders:true,stopped:false,catalog:false,sales:false,queue:false,drafts:false,revision:1};
const req=(body:object)=>new NextRequest("https://example.org/api/admin/muse-access",{method:"POST",headers:{origin:"https://example.org","content-type":"application/json"},body:JSON.stringify(body)});
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks();});
it("preserves env-only deployment and gates drafts",async()=>{
 vi.stubEnv("MUSE_ACCESS_MANAGED","0");vi.stubEnv("MUSE_DRAFTS_ENABLED","1");
 expect(await museAllowed("orders")).toBe(true);
 expect(await museAllowed("drafts")).toBe(false);
 expect(mocks.single).not.toHaveBeenCalled();
});
it("denies on stop, failed reads, malformed records and missing env scopes",async()=>{
 vi.stubEnv("MUSE_ACCESS_MANAGED","1");vi.stubEnv("MUSE_READ_SCOPES","");
 mocks.single.mockResolvedValueOnce({data:{...policy,stopped:true}}).mockResolvedValueOnce({error:true}).mockResolvedValueOnce({data:policy});
 expect(await museAllowed("orders")).toBe(false);
 expect(await museAllowed("orders")).toBe(false);
 expect(await museAllowed("orders")).toBe(true);
 expect(await museAllowed("sales")).toBe(false);
 expect(validPolicy({...policy,orders:"true"})).toBe(false);
});
it("requires admin, rejects stale revisions, allows stop and respects env limits",async()=>{
 vi.stubEnv("MUSE_ACCESS_MANAGED","1");vi.stubEnv("MUSE_READ_SCOPES","");
 mocks.auth.mockResolvedValueOnce(false).mockResolvedValue(true);
 mocks.single.mockResolvedValue({data:policy});
 mocks.insert.mockResolvedValue({});
 expect((await POST(req(policy))).status).toBe(401);
 expect((await POST(req({...policy,revision:2}))).status).toBe(409);
 expect((await POST(req({...policy,sales:true}))).status).toBe(403);
 expect((await POST(req({...policy,token:"x"}))).status).toBe(400);
 expect(mocks.insert).not.toHaveBeenCalled();
 expect((await POST(req({action:"stop"}))).status).toBe(200);
 expect(mocks.insert).toHaveBeenCalledWith({...policy,revision:2,stopped:true});
});
