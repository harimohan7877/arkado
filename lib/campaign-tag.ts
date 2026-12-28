// Keep the entire tag below the order list's 80-character limit.
export const channels = ["instagram", "youtube", "facebook", "whatsapp"] as const;
export const campaignPattern = /^[a-z0-9_-]{1,64}$/i;

function channel(value: string) {
  const source = value.trim().toLowerCase();
  if (source === "ig") return "instagram";
  if (source === "fb") return "facebook";
  if (source === "yt") return "youtube";
  return channels.find(c => c === source);
}

export function landingTag(search: string) {
  const params = new URLSearchParams(search);
  const source = params.get("utm_source")?.trim();
  if (!source) return "";
  const name = channel(source);
  if (!name) return "other";
  const campaign = params.get("utm_campaign") ?? "";
  return campaignPattern.test(campaign) ? name + ":" + campaign : name;
}

export function parseTag(tag = "") {
  const [raw, campaign, extra] = tag.trim().split(":");
  const name = channel(raw);
  if (!name) return {source: tag.trim() ? "Other tagged" : "Unattributed"};
  return {
    source: name,
    campaign: extra === undefined && campaign && campaignPattern.test(campaign) ? campaign : undefined,
  };
}
