"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";

export default function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const target = searchParams.get("redirect");
  const redirect = target?.startsWith("/ranjeet/admin?") ? target : "/ranjeet/admin";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin) return;
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pin.trim(), code }),
      });

      if (res.ok) {
        // Session cookie is set by the server as HttpOnly — nothing to store
        // client-side. The raw passcode never reaches the browser.
        router.push(redirect);
        router.refresh();
      } else {
        setError(res.status===429 ? "बहुत ज़्यादा प्रयास हुए हैं। कुछ देर बाद कोशिश करें।" : res.status===401 ?
          "पासवर्ड और अगर 2FA चालू है तो नया कोड जाँचें।" : "लॉगिन सेवा अभी उपलब्ध नहीं है।");
        setLoading(false);
      }
    } catch {
      setError("सर्वर से कनेक्ट करने में समस्या आई। पुनः प्रयास करें।");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-sm bg-white border border-stone-200 rounded-2xl shadow-sm p-8 text-center">
        {/* Original Arkado Logo */}
        <div className="relative h-12 w-44 mx-auto mb-6 flex items-center justify-center">
          <Image
            src="/logo.svg"
            alt="Arkado"
            width={180}
            height={56}
            priority
            unoptimized
            className="object-contain w-full h-full"
          />
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
              {error}
            </div>
          )}

          <div className="relative">
            <input
              type={showPin ? "text" : "password"}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="पासवर्ड दर्ज करें"
              className="w-full pl-4 pr-16 py-3 rounded-xl border border-stone-300 text-stone-900 text-sm focus:outline-none focus:border-stone-800 focus:ring-1 focus:ring-stone-800 transition"
              autoFocus
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => setShowPin(!showPin)}
              className="absolute right-2.5 top-2.5 px-2 py-1 text-xs text-stone-500 hover:text-stone-800 transition cursor-pointer"
            >
              {showPin ? "छिपाएँ" : "देखें"}
            </button>
          </div>

          <input type="password" autoComplete="one-time-code" value={code}
            onChange={event => setCode(event.target.value)}
            placeholder="Authenticator or recovery code (if enabled)"
            className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm" />
          <button
            type="submit"
            disabled={loading || !pin}
            className="w-full py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-sm transition disabled:opacity-50 cursor-pointer"
          >
            {loading ? "सत्यापित हो रहा है..." : "लॉगिन करें"}
          </button>
        </form>
      </div>
    </div>
  );
}
