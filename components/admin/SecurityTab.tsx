"use client";

import { useEffect, useState, type FormEvent } from "react";

export default function SecurityTab() {
  const [action, setAction] = useState("password");
  const [codes, setCodes] = useState<string[]>([]);
  const [status, setStatus] = useState<{
    enabled: boolean;
    factor: boolean;
    history: { id: number; logged_at: string; device: string; success: boolean }[] | null;
  }>();
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/security", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setStatus(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load security settings. Sign in again.");
      });
    return () => controller.abort();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    if (action === "password" && password !== fields.get("confirm"))
      return setError("Passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          code: fields.get("code"),
          current: fields.get("current"),
          password: action === "password" ? password : undefined,
        }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        if (result.codes) {
          setPassword("");
          setCodes(result.codes);
          return;
        }
        window.location.replace("/ranjeet/admin/login");
        return;
      }
      setError(result.error || "Please sign in again.");
    } catch {
      setError("Could not confirm the change. Sign in again to check.");
    }
    setBusy(false);
  }
  if (codes.length)
    return (
      <section className="rounded-2xl bg-white p-5">
        <h2 className="text-xl font-bold">Save your recovery codes now</h2>
        <p>
          Each code works once with your password when 2FA is active. Previous codes have expired.
          All devices are signed out.
        </p>
        <pre className="my-5 select-all whitespace-pre-wrap break-all text-xs">
          {codes.join("\n")}
        </pre>
        <a className="underline" href="/ranjeet/admin/login">
          I saved the codes · Sign in
        </a>
      </section>
    );
  if (!status) return <p role="status">{error || "Loading security settings…"}</p>;
  if (!status.enabled)
    return (
      <p>
        Managed passwords are off. Apply the admin security migration and enable
        ADMIN_MANAGED_PASSWORD in Vercel.
      </p>
    );
  const actions = ["password", "logout", "codes"];
  const type = visible ? "text" : "password";
  const input =
    "mt-2 w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-base font-normal";
  return (
    <section className="max-w-xl rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
      <h2 className="text-xl font-bold">Admin security</h2>
      <p className="mt-2 text-sm text-stone-600">
        Two-factor authentication is {status.factor ? "on" : "off"}. Each action signs you out on
        every device, including this one.
      </p>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="mt-5 space-y-5 text-sm font-semibold">
          <div className="flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1">
            {["Change password", "Sign out everywhere", "Recovery codes"].map((label, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={action === actions[index]}
                className="min-w-24 flex-1 rounded-lg p-3 aria-pressed:bg-white aria-pressed:shadow-sm"
                onClick={() => {
                  setAction(actions[index]);
                  setVisible(false);
                  setError("");
                  setPassword("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="block">
            Current password
            <input
              className={input}
              required
              name="current"
              type={type}
              autoComplete="current-password"
            />
          </label>
          {status.factor && (
            <label className="block">
              Fresh authenticator or recovery code
              <input
                name="code"
                type="password"
                autoComplete="one-time-code"
                required
                className={input}
              />
            </label>
          )}
          {action === "codes" && <p>Generating 8 new codes invalidates all previous codes.</p>}
          {action === "password" && (
            <>
              <label className="block">
                New password
                <input
                  className={input}
                  name="password"
                  required
                  minLength={15}
                  maxLength={128}
                  type={type}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <p className="text-xs font-normal text-stone-600">
                Use a unique passphrase. 15–128 characters, no leading or trailing spaces.
              </p>
              <meter
                aria-label="Password length"
                min={0}
                max={24}
                low={15}
                high={20}
                optimum={24}
                value={password.length}
                className="w-full"
              />
              <label className="block">
                Confirm new password
                <input
                  className={input}
                  required
                  name="confirm"
                  type={type}
                  autoComplete="new-password"
                />
              </label>
            </>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={visible}
              onChange={(event) => setVisible(event.target.checked)}
            />
            Show passwords
          </label>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="w-full rounded-xl bg-stone-900 p-3 text-white disabled:opacity-60"
          >
            {busy
              ? "Working…"
              : action === "codes"
                ? "Replace recovery codes"
                : action === "logout"
                  ? "Sign out everywhere"
                  : "Change password and sign out"}
          </button>
        </fieldset>
      </form>
      <h3 className="mt-8 font-bold">Recent sign-in attempts</h3>
      {!status.history ? (
        <p>History unavailable</p>
      ) : status.history.length === 0 ? (
        <p>No attempts recorded.</p>
      ) : (
        status.history.map((entry) => (
          <div
            key={entry.id}
            className="flex flex-wrap justify-between gap-2 border-b border-stone-100 py-3 text-sm"
          >
            <span>
              {new Date(entry.logged_at).toLocaleString("en-IN")} · {entry.device}
            </span>
            <span className={entry.success ? "text-green-700" : "text-red-700"}>
              {entry.success ? "Signed in" : "Failed"}
            </span>
          </div>
        ))
      )}
    </section>
  );
}
