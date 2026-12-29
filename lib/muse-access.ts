export const scopes = ["orders","catalog","queue","sales","drafts"] as const;
type Scope = typeof scopes[number];
export type MusePolicy = Record<Scope, boolean> & {stopped:boolean; revision:number};
export const managedAccess = () => process.env.MUSE_ACCESS_MANAGED === "1";

export function canEnable(scope:Scope) {
  if (process.env.MUSE_DISABLED==="1") return false;
  if (scope==="orders") return true;
  if (scope==="drafts") return managedAccess() && process.env.MUSE_DRAFTS_ENABLED==="1";
  return scopes.includes(scope) &&
    !!process.env.MUSE_READ_SCOPES?.split(",").map(v=>v.trim()).includes(scope);
}

export function validPolicy(value:unknown):value is MusePolicy {
  if(!value || typeof value!=="object" || Array.isArray(value)) return false;
  const row=value as Record<string,unknown>;
  return Object.keys(row).length===7 && typeof row.revision==="number" &&
    Number.isSafeInteger(row.revision) && row.revision>0 && row.revision<2147483647 &&
    [...scopes,"stopped"].every(k=>typeof row[k]==="boolean");
}

const fields="revision,stopped,orders,catalog,queue,sales,drafts";
export async function readPolicy():Promise<MusePolicy> {
  const {supabaseAdmin}=await import("./supabase");
  const {data,error}=await supabaseAdmin.from("arkado_muse_access").select(fields)
    .order("revision",{ascending:false}).limit(1).single();
  if(error || !validPolicy(data)) throw Error("Muse access unavailable");
  return data;
}

export async function museAllowed(scope:Scope):Promise<boolean> {
  if(!canEnable(scope)) return false;
  if(!managedAccess()) return true;
  try {
    const policy=await readPolicy();
    return !policy.stopped && policy[scope];
  } catch {
    console.warn("muse_access_unavailable");
    return false;
  }
}
