import { acceptFactor } from "@/lib/admin-factor";
import { credentials, managed, matchesPassword } from "@/lib/admin-credentials";
import { NextRequest, NextResponse } from "next/server";
import {
  createAdminSessionToken,
  ADMIN_SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/admin-auth";
import { checkLoginThrottle, recordFailedLogin, clearLoginAttempts } from "@/lib/login-throttle";

// Cookies from the old passcode-in-cookie scheme — cleared on login/logout
// so stale copies never linger in the browser.
const LEGACY_COOKIES = ["arkado-admin-verified", "sarkari-saathi-admin-verified"];

async function recordAccess(req: NextRequest, success: boolean) {
  if (!managed()) return;
  const ua = req.headers.get("user-agent") || "";
  const device = ua.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/i)?.[0] || "Other";
  try {
    const { supabaseAdmin } = await import("@/lib/supabase");
    const { error } = await supabaseAdmin.from("admin_access_history").insert({ device, success });
    if (error) console.warn("Admin history unavailable");
  } catch {
    console.warn("Admin history unavailable");
  }
}

export async function POST(req: NextRequest) {
  try {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded
      ? forwarded.split(",")[0].trim()
      : req.headers.get("x-real-ip") || "unknown_ip";

    // Brute-force protection (persistent Supabase-backed, in-memory fallback).
    // Never throws — login keeps working even if throttling storage is down.
    const throttle = await checkLoginThrottle(ip);
    if (throttle.locked) {
      return NextResponse.json(
        {
          error: `Too many failed attempts. Locked out for ${throttle.remainingMinutes} more minute(s).`,
        },
        { status: 429 }
      );
    }

    const { pin, code } = await req.json();
    const cleanPin = typeof pin === "string" ? pin.trim() : "";
    const { version, hash } = await credentials();
    if (
      !cleanPin ||
      cleanPin.length > 512 ||
      !(await matchesPassword(cleanPin, hash)) ||
      !(await acceptFactor(code, version))
    ) {
      await Promise.all([recordFailedLogin(ip), recordAccess(req, false)]);
      return NextResponse.json({ error: "Invalid PIN" }, { status: 401 });
    }

    // On successful login, clear attempts for this IP
    await Promise.all([clearLoginAttempts(ip), recordAccess(req, true)]);

    // Issue a signed session. The raw passcode is NEVER sent to the browser —
    // only an HMAC-signed token in an HttpOnly cookie (JS cannot read it).
    let token: string;
    try {
      token = await createAdminSessionToken(Date.now(), version);
    } catch {
      console.error("[admin-login] SESSION_SECRET is not configured");
      return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });
    }

    const res = NextResponse.json({ success: true });
    res.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    // Clear any legacy passcode cookies from the old scheme
    for (const name of LEGACY_COOKIES) {
      res.cookies.set(name, "", { path: "/", maxAge: 0 });
    }
    return res;
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
