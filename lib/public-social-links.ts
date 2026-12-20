function platformUrl(value: string | undefined, domain: string): URL | undefined {
  try {
    const url = new URL(value || "");
    if (
      url.protocol === "https:" &&
      (url.hostname === domain || url.hostname === `www.${domain}`) &&
      !url.username && !url.password && !url.port
    ) return url;
  } catch {
    // Empty or invalid setting. The corresponding action stays hidden.
  }
}

export function getSocialProfile(value: string | undefined, domain: "instagram.com" | "facebook.com") {
  const url = platformUrl(value, domain);
  return url && url.pathname !== "/" ? url.href : undefined;
}

export function getWhatsAppChannel(value: string | undefined) {
  const url = platformUrl(value, "whatsapp.com");
  return url && /^\/channel\/[a-z0-9_-]+\/?$/i.test(url.pathname) ? url.href : undefined;
}

// Community/group invites are separate from the public updates channel and support number.
export function getWhatsAppCommunity(value?: string) {
  try {
    const url = new URL(value?.trim() || "");
    if (url.origin !== "https://chat.whatsapp.com" || url.username || url.password ||
        !/^\/[A-Za-z0-9_-]{10,64}\/?$/.test(url.pathname)) return;
    return url.origin + url.pathname;
  } catch { return; }
}
