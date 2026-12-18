"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";

function recoveryClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        storageKey: "arkado-recovery",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: true,
      },
    }
  );
}

export default function ResetPassword() {
  const [client, setClient] = useState<ReturnType<typeof recoveryClient>>();
  const [mode, setMode] = useState<"checking" | "request" | "change" | "done">("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    // Isolate recovery from the regular signed-in user, including on shared devices.
    const timer = setTimeout(() => {
      const hasLink = !!location.hash || location.search.includes("error");
      const authClient = recoveryClient();
      setClient(authClient);
      authClient.auth.getSession().then(({ data }) => {
        if (!active) return;
        if (data.session && hasLink) setMode("change");
        else {
          setMode("request");
          if (hasLink) setMessage("Invalid or expired link. Request a fresh email.");
        }
      });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <main className="mx-auto max-w-md space-y-5 px-5 py-16">
      <h1 className="text-2xl font-bold">Reset your password</h1>
      {mode === "checking" && <p>Checking reset link…</p>}
      {(mode === "request" || mode === "change") && (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !client) return;
            const value = String(new FormData(e.currentTarget).get("value") || "");
            setBusy(true);
            try {
              if (mode === "request") {
                const { error } = await client.auth.resetPasswordForEmail(value.trim(), {
                  redirectTo: location.origin + "/auth/reset",
                });
                if (error) throw error;
                setMessage(
                  "If this email is registered, check your inbox and spam for a reset link."
                );
              } else {
                const { error } = await client.auth.updateUser({ password: value });
                if (error) throw error;
                setMessage("Password changed. Sign in with your new password.");
                await client.auth.signOut({ scope: "local" }).catch(() => {});
              }
              setMode("done");
            } catch {
              setMessage(
                mode === "request"
                  ? "Could not request a reset. Wait a minute and try again."
                  : "Could not change password. Try a stronger password or request a fresh link."
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block">
            {mode === "request" ? "Account email" : "New password (8+ characters)"}
            <input
              className="mt-2 block w-full rounded-xl border px-3 py-3"
              name="value"
              required
              type={mode === "request" ? "email" : "password"}
              minLength={mode === "change" ? 8 : undefined}
              autoComplete={mode === "request" ? "email" : "new-password"}
            />
          </label>
          <button
            disabled={busy}
            className="rounded-xl bg-amber-800 px-5 py-3 font-bold text-white"
          >
            {busy ? "Please wait…" : mode === "request" ? "Email reset link" : "Save new password"}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
      <Link className="underline" href="/auth">
        Back to sign in
      </Link>
    </main>
  );
}
