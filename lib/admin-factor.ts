import { createHash, randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import { managed } from "./admin-credentials";

export function factorEnabled() {
  return !!process.env.ADMIN_TOTP_SECRET;
}

export function recoveryDigest(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export function newRecoveryCodes() {
  return Array.from({ length: 8 }, () => randomBytes(16).toString("hex"));
}

export async function acceptFactor(input: unknown, version: string) {
  const secret = process.env.ADMIN_TOTP_SECRET;
  if (!secret) return true;
  if (!managed() || !version || typeof input !== "string") return false;
  const code = input.trim();
  const { supabaseAdmin } = await import("./supabase");
  const table = supabaseAdmin.from("admin_security");
  const otp = new TOTP({ secret: Secret.fromBase32(secret) });
  if (/^\d{6}$/.test(code)) {
    const timestamp = Date.now();
    const delta = otp.validate({ token: code, timestamp, window: 1 });
    if (delta === null) return false;
    const step = Math.floor(timestamp / 30000) + delta;
    const { data, error } = await table
      .update({ last_step: step })
      .eq("id", 1)
      .eq("session_version", version)
      .lt("last_step", step)
      .select("id")
      .maybeSingle();
    if (error) throw new Error("Second factor unavailable");
    return !!data;
  }
  if (!/^[a-f0-9]{32}$/.test(code)) return false;
  const { data, error } = await supabaseAdmin.rpc("consume_admin_recovery", {
    digest_value: recoveryDigest(code),
    expected_version: version,
  });
  if (error) throw new Error("Recovery unavailable");
  return data === true;
}
