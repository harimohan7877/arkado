import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {gzipSync,gunzipSync} from "node:zlib";
import {applyPatch,parsePatch,updatePatch} from "@/lib/catalog-overlay";
import {publish} from "@/lib/catalog-r2";
import {savedKits,syncSnapshot} from "@/lib/catalog-snapshot";

const send = vi.hoisted(()=>vi.fn());
vi.mock("@aws-sdk/client-s3",()=>({
  S3Client: class {send=send},
  GetObjectCommand: class {constructor(public input:object){}},
  PutObjectCommand: class {constructor(public input:object){}},
}));
const row = {id:"a",price:59,title:"GK",is_active:true,drive_url:"private",file_url:"private",
  syllabus_preview:[{subject:"GK",chapters:["History",{secret:"private"}],secret:"private"}]};
function response(id:string) {
  const entries=Object.entries(updatePatch({},[{...row,id}]));
  const body=gzipSync(JSON.stringify({entries,count:1,version:1}));
  return {ETag:id,ContentLength:body.length,Body:{transformToByteArray:async()=>body}};
}
const failure = (name:string)=>Object.assign(new Error(name),{name});
beforeEach(()=>{
  send.mockReset();
  for(const key of ["ARKADO_CATALOG_BUCKET","ARKADO_CATALOG_ACCESS_KEY_ID","ARKADO_CATALOG_SECRET_ACCESS_KEY","R2_ENDPOINT"])
    vi.stubEnv(key,"fixture");
  vi.stubEnv("ARKADO_CATALOG_R2","1");
});
afterEach(()=>vi.unstubAllEnvs());

it("only publishes approved fields and creates conditionally",async()=>{
  send.mockRejectedValueOnce(failure("NoSuchKey")).mockResolvedValueOnce({});
  await publish([row]);
  const request=send.mock.calls[1][0].input;
  expect(request.IfNoneMatch).toBe("*");
  const raw=gunzipSync(request.Body).toString();
  expect(raw).not.toContain("private");
  const patch=parsePatch(raw);
  expect(applyPatch([],patch)[0].price).toBe(59);
  expect(applyPatch(applyPatch([],patch),updatePatch(patch,[{id:"a",is_active:false}]))).toEqual([]);
  expect(()=>parsePatch(raw.replace('"count":1','"count":2'))).toThrow();
});
it("merges a concurrent unrelated edit with a fresh ETag",async()=>{
  send.mockResolvedValueOnce(response("b")).mockRejectedValueOnce(failure("PreconditionFailed"))
    .mockResolvedValueOnce(response("c")).mockResolvedValueOnce({});
  await publish([row]);
  const req=send.mock.calls[3][0].input;
  expect(req.IfMatch).toBe("c");
  expect(Object.keys(parsePatch(gunzipSync(req.Body).toString())).sort()).toEqual(["a","c"]);
});
it("rejects a race on the same kit",async()=>{
  send.mockResolvedValueOnce(response("b")).mockRejectedValueOnce(failure("PreconditionFailed"))
    .mockResolvedValueOnce(response("a"));
  await expect(publish([row])).rejects.toThrow("Concurrent");
  expect(send).toHaveBeenCalledTimes(3);
});
it("does not overwrite unreadable objects or fail a successful primary save",async()=>{
  send.mockRejectedValueOnce(failure("AccessDenied"));
  await expect(syncSnapshot([row])).resolves.toBeUndefined();
  expect(send).toHaveBeenCalledTimes(1);
});
it("deduplicates snapshot reads and retains the last good copy on failure",async()=>{
  send.mockResolvedValueOnce(response("extra"));
  const [a,b]=await Promise.all([savedKits(),savedKits()]);
  expect(a).toBe(b);
  expect(a).toHaveLength(4703);
  expect(send).toHaveBeenCalledTimes(1);
  send.mockRejectedValue(failure("TimeoutError"));
  await syncSnapshot([row]);
  expect(await savedKits()).toBe(a);
});
it("blocks the public uploads bucket and defaults to off",async()=>{
  vi.stubEnv("ARKADO_CATALOG_BUCKET","arkado-uploads");
  vi.stubEnv("R2_BUCKET_NAME","arkado-uploads");
  await expect(publish([row])).rejects.toThrow("configuration");
  vi.stubEnv("ARKADO_CATALOG_R2","");
  await syncSnapshot([row]);
  expect(await savedKits()).toHaveLength(4702);
  expect(send).not.toHaveBeenCalled();
});

it("repairs a missed change from complete inventory, then skips identical writes",async()=>{
  const {prepareRecovery}=await import("@/lib/catalog-snapshot");
  vi.stubEnv("ARKADO_CATALOG_R2","0");
  const base=await savedKits();
  vi.stubEnv("ARKADO_CATALOG_R2","1");
  const inventory=base.map(x=>({...x}));
  inventory[0].price+=1;
  inventory.pop();
  send.mockRejectedValueOnce(failure("NoSuchKey")).mockResolvedValueOnce({});
  expect(await (await prepareRecovery())!(inventory)).toBe(true);
  const req=send.mock.calls[1][0].input;
  expect(req.IfNoneMatch).toBe("*");
  const patch=parsePatch(gunzipSync(req.Body).toString());
  expect(Object.keys(patch)).toHaveLength(2);
  expect(patch[base[0].id]?.price).toBe(inventory[0].price);
  expect(patch[base.at(-1)!.id]).toBeNull();
  send.mockResolvedValueOnce({ETag:"latest",ContentLength:req.Body.length,Body:{transformToByteArray:async()=>req.Body}});
  expect(await (await prepareRecovery())!(inventory)).toBe(false);
  expect(send).toHaveBeenCalledTimes(3);
});
it("refuses truncated inventories and never retries a conflicting recovery",async()=>{
  const {prepareRecovery}=await import("@/lib/catalog-snapshot");
  send.mockResolvedValueOnce(response("other"));
  expect(await (await prepareRecovery())!([row])).toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
  vi.stubEnv("ARKADO_CATALOG_R2","0");
  const base=await savedKits();
  vi.stubEnv("ARKADO_CATALOG_R2","1");
  send.mockResolvedValueOnce(response("other")).mockRejectedValueOnce(failure("PreconditionFailed"));
  expect(await (await prepareRecovery())!(base.map(x=>({...x})))).toBe(false);
  expect(send.mock.calls[2][0].input.IfMatch).toBe("other");
  expect(send).toHaveBeenCalledTimes(3);
});
