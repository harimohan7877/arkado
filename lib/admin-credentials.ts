import { pbkdf2, randomBytes, randomUUID, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(pbkdf2);
export const managed = () => process.env.ADMIN_MANAGED_PASSWORD === "true";

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 600000, 32, "sha256");
  return "pbkdf2-sha256:600000:" + salt + ":" + key.toString("hex");
}

export async function matchesPassword(password: string, hash: string | null) {
  if (hash === null) {
    const bootstrap = process.env.ADMIN_PASSCODE;
    const digest = (value: string) => createHash("sha256").update(value).digest();
    return !!bootstrap && timingSafeEqual(digest(password), digest(bootstrap));
  }
  if (!/^pbkdf2-sha256:600000:[a-f0-9]{32}:[a-f0-9]{64}$/.test(hash))
    throw new Error("Invalid credential format");
  const [, , salt, expected] = hash.split(":");
  return timingSafeEqual(
    await derive(password, salt, 600000, 32, "sha256"),
    Buffer.from(expected, "hex")
  );
}

async function securityTable() {
  const { supabaseAdmin } = await import("./supabase");
  return supabaseAdmin.from("admin_security");
}

export async function sessionVersion() {
  const { data, error } = await (
    await securityTable()
  )
    .select("session_version")
    .eq("id", 1)
    .single();
  if (error || !data?.session_version) throw new Error("Admin session store unavailable");
  return String(data.session_version);
}

export async function credentials() {
  if (!managed()) return { version: "", hash: null };
  const { data, error } = await (
    await securityTable()
  )
    .select("session_version,password_hash")
    .eq("id", 1)
    .single();
  if (error || !data?.session_version || data.password_hash === undefined)
    throw new Error("Admin credentials unavailable");
  return { version: String(data.session_version), hash: data.password_hash as string | null };
}

// Compare-and-swap prevents concurrent requests overwriting a newer password.
export async function rotate(version: string, password?: string, recoveryHashes?: string[]) {
  const changes = password
    ? { password_hash: await hashPassword(password), changed_at: new Date().toISOString() }
    : {};
  const { data, error } = await (
    await securityTable()
  )
    .update({
      ...changes,
      ...(recoveryHashes ? { recovery_hashes: recoveryHashes } : {}),
      session_version: randomUUID(),
    })
    .eq("id", 1)
    .eq("session_version", version)
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Admin update unavailable");
  return !!data;
}
