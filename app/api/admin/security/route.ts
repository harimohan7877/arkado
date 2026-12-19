import { acceptFactor, factorEnabled, newRecoveryCodes, recoveryDigest } from "@/lib/admin-factor";
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, verifyAdminSession } from "@/lib/admin-auth";
import { credentials, managed, matchesPassword, rotate } from "@/lib/admin-credentials";
import { checkLoginThrottle, recordFailedLogin } from "@/lib/login-throttle";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function GET(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return fail(401, "Sign in again.");
  const headers = { "Cache-Control": "private, no-store" };
  if (!managed()) return NextResponse.json({ enabled: false }, { headers });
  const { supabaseAdmin } = await import("@/lib/supabase");
  const { data, error } = await supabaseAdmin
    .from("admin_access_history")
    .select("id,logged_at,device,success")
    .order("id", { ascending: false })
    .limit(10);
  return NextResponse.json(
    { enabled: true, factor: factorEnabled(), history: error ? null : data },
    { headers }
  );
}

export async function POST(req: NextRequest) {
  // NextURL normalizes loopback addresses. Keep the browser's actual Host and port.
  const host = req.headers.get("host") || req.nextUrl.host;
  const protocol = process.env.VERCEL === "1" ? "https:" : req.nextUrl.protocol;
  if (
    req.headers.get("origin") !== protocol + "//" + host ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  ) {
    return fail(403, "Open Security on the admin site.");
  }
  if (!managed()) return fail(503, "Managed passwords are not enabled.");
  try {
    if (!(await verifyAdminSession(req))) return fail(401, "Sign in again.");
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      req.headers.get("x-real-ip") ||
      "unknown_ip";
    if ((await checkLoginThrottle(ip)).locked)
      return fail(429, "Too many attempts. Try again later.");
    const { action, current, password, code } = (await req.json().catch(() => ({}))) || {};
    if (
      !["password", "logout", "codes"].includes(action) ||
      typeof current !== "string" ||
      !current ||
      current.length > 512
    )
      return fail(400, "Check the current password.");
    if (
      action === "password" &&
      (typeof password !== "string" ||
        password.trim() !== password ||
        password.length < 15 ||
        password.length > 128 ||
        password === current)
    )
      return fail(400, "Use a different password of 15–128 characters without spaces at the ends.");
    const { version, hash } = await credentials();
    const token = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    if (!token?.startsWith("v2:" + version + ".")) return fail(409, "Sign in again.");
    if (!(await matchesPassword(current, hash)) || !(await acceptFactor(code, version))) {
      await recordFailedLogin(ip);
      return fail(403, "Check the password and use a fresh code if 2FA is enabled.");
    }
    const codes = action === "codes" ? newRecoveryCodes() : undefined;
    if (
      !(await rotate(
        version,
        action === "password" ? password : undefined,
        codes?.map(recoveryDigest)
      ))
    )
      return fail(409, "Sign in again.");
    const result = NextResponse.json(
      { success: true, codes },
      { headers: { "Cache-Control": "private, no-store" } }
    );
    result.cookies.delete(ADMIN_SESSION_COOKIE);
    return result;
  } catch {
    return fail(503, "Security service unavailable. Sign in again to check your changes.");
  }
}
