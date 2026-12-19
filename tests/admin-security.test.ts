import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { TOTP } from "otpauth";
import { POST } from "@/app/api/admin/security/route";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  verifyAdminSessionToken,
} from "@/lib/admin-auth";
import { hashPassword, matchesPassword, rotate, sessionVersion } from "@/lib/admin-credentials";
import { acceptFactor, newRecoveryCodes } from "@/lib/admin-factor";

const revision = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
vi.mock("@/lib/admin-credentials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-credentials")>()),
  sessionVersion: vi.fn(),
  credentials: async () => ({ version: revision, hash: null }),
  rotate: vi.fn(),
}));
vi.mock("@/lib/login-throttle", () => ({
  checkLoginThrottle: async () => ({ locked: false }),
  recordFailedLogin: vi.fn(),
}));
const stepClaim = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: {
    from: () => ({
      update() {
        return this;
      },
      eq() {
        return this;
      },
      lt() {
        return this;
      },
      select() {
        return this;
      },
      maybeSingle: stepClaim,
    }),
  },
}));

beforeEach(() => {
  vi.stubEnv("ADMIN_MANAGED_PASSWORD", "true");
  vi.stubEnv("SESSION_SECRET", "local-test-secret");
  vi.stubEnv("ADMIN_TOTP_SECRET", "");
  vi.mocked(sessionVersion).mockResolvedValue(revision);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

async function change(current: string, origin = "https://example.test") {
  const token = await createAdminSessionToken(Date.now(), revision);
  return POST(
    new NextRequest("https://example.test/api/admin/security", {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        cookie: ADMIN_SESSION_COOKIE + "=" + token,
      },
      body: JSON.stringify({ action: "password", current, password: "long new test password" }),
    })
  );
}

it("invalidates sessions after rotation and fails closed on storage failure", async () => {
  const token = await createAdminSessionToken(Date.now(), revision);
  expect(await verifyAdminSessionToken(token)).toBe(true);
  vi.mocked(sessionVersion).mockResolvedValueOnce("different").mockRejectedValueOnce(new Error());
  expect(await verifyAdminSessionToken(token)).toBe(false);
  expect(await verifyAdminSessionToken(token)).toBe(false);
});
it("does not accept the bootstrap password after a hash is stored", async () => {
  const hash = await hashPassword("new password for testing");
  expect(await matchesPassword("new password for testing", hash)).toBe(true);
  expect(await matchesPassword(process.env.ADMIN_PASSCODE!, hash)).toBe(false);
});
it("rejects cross-origin changes and incorrect passwords", async () => {
  expect((await change(process.env.ADMIN_PASSCODE!, "https://other.test")).status).toBe(403);
  expect((await change("incorrect")).status).toBe(403);
  expect(rotate).not.toHaveBeenCalled();
});
it("expires the cookie on success and rejects stale writes", async () => {
  vi.mocked(rotate).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  const response = await change(process.env.ADMIN_PASSCODE!);
  expect(response.status).toBe(200);
  expect(response.cookies.get(ADMIN_SESSION_COOKIE)?.value).toBe("");
  expect((await change(process.env.ADMIN_PASSCODE!)).status).toBe(409);
});
it("requires an unused authenticator step", async () => {
  const otp = new TOTP();
  vi.stubEnv("ADMIN_TOTP_SECRET", otp.secret.base32);
  stepClaim.mockResolvedValueOnce({ data: { id: 1 } }).mockResolvedValueOnce({ data: null });
  const code = otp.generate();
  expect(await acceptFactor(code, revision)).toBe(true);
  expect(await acceptFactor(code, revision)).toBe(false);
  expect(await acceptFactor("", revision)).toBe(false);
  expect(new Set(newRecoveryCodes()).size).toBe(8);
});

it("accepts the original loopback host but rejects a different port", async () => {
  vi.stubEnv("VERCEL", "");
  const token = await createAdminSessionToken(Date.now(), revision);
  vi.mocked(rotate).mockResolvedValueOnce(true);
  const submit = (port: number) =>
    POST(
      new NextRequest("http://localhost:3189/api/admin/security", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3189",
          origin: "http://127.0.0.1:" + port,
          "content-type": "application/json",
          cookie: ADMIN_SESSION_COOKIE + "=" + token,
        },
        body: JSON.stringify({ action: "logout", current: process.env.ADMIN_PASSCODE }),
      })
    );
  expect((await submit(3190)).status).toBe(403);
  expect((await submit(3189)).status).toBe(200);
});
