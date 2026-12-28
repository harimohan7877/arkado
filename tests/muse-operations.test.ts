import {it,expect,vi,afterEach} from "vitest";
import {GET} from "@/app/api/muse/operations/route";
afterEach(()=>vi.unstubAllEnvs());
const key="x".repeat(64);
function request(view:string,token=key){
  vi.stubEnv("VERCEL_ENV","production");
  vi.stubEnv("MUSE_API_TOKEN",key);
  return GET(new Request("https://example.org/?view="+view,{headers:{authorization:"Bearer "+token}}));
}
it("does not expand credentials by default",async()=>{
 vi.stubEnv("MUSE_READ_SCOPES","");
 expect((await request("catalog","bad")).status).toBe(401);
 expect((await request("catalog")).status).toBe(403);
 vi.stubEnv("MUSE_READ_SCOPES","catalog");
 expect((await request("queue")).status).toBe(403);
 vi.stubEnv("MUSE_DISABLED","1");
 expect((await request("catalog")).status).toBe(401);
});
it("projects bounded public fields only",async()=>{
 vi.stubEnv("MUSE_READ_SCOPES","catalog");
 const result=await (await request("catalog")).json();
 expect(result.items).toHaveLength(25);
 expect(JSON.stringify(result)).not.toMatch(/drive_url|customer|https:/);
 expect((await request("catalog&page=0")).status).toBe(400);
});
