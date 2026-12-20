import { getWhatsAppCommunity } from "@/lib/public-social-links";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { r2PublicUrl } from "@/lib/r2";
import { isPaperCbtKey, parsePaperCbt } from "@/lib/free-mocks/papers";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getStoreData, patchStoreSettings } from "@/lib/store-data";
import { isSettingsObject, withoutRetiredPaymentSettings } from "@/lib/settings-patch";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const data = await getStoreData("settings", "data/settings.json", {});
  return NextResponse.json(withoutRetiredPaymentSettings(data));
}

export async function POST(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const patch: unknown = await req.json().catch(() => null);
  if (!isSettingsObject(patch)) {
    return NextResponse.json({ error: "Invalid settings update." }, { status: 400 });
  }

  if (isSettingsObject(patch.social) && Object.hasOwn(patch.social, "whatsapp_community_url")) {
    const value = patch.social.whatsapp_community_url;
    if (value !== "" && (typeof value !== "string" || !getWhatsAppCommunity(value))) {
      return NextResponse.json({ error: "Use a https://chat.whatsapp.com/ invite or leave it blank." }, { status: 400 });
    }
    patch.social.whatsapp_community_url = getWhatsAppCommunity(value) || "";
  }

  if (Object.hasOwn(patch, "paper_cbts")) {
    const entries = patch.paper_cbts;
    if (!isSettingsObject(entries) || Object.keys(entries).length > 5000) {
      return NextResponse.json({ error: "Invalid paper CBT registry." }, { status: 400 });
    }
    const verifiedEntries = [];
    const paths = new Set<string>();
    for (const [key, value] of Object.entries(entries)) {
      const entry = value === null ? null : parsePaperCbt(value);
      if (!isPaperCbtKey(key) || (value !== null && entry === null)) {
        return NextResponse.json({ error: "Review the paper, title, language and public CBT path." }, { status: 400 });
      }
      if (entry) paths.add(entry.href);
      verifiedEntries.push([key, entry]);
    }
    for (const path of paths) {
      if (existsSync(join(process.cwd(), "public", path))) continue;
      const url = r2PublicUrl(path.slice(1));
      const response = url && await fetch(url, {
        method: "HEAD",
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      }).catch(() => null);
      if (!response || !response.ok || !response.headers.get("content-type")?.includes("text/html")) {
        return NextResponse.json({ error: `The CBT file could not be verified in R2. Check ${path} and retry.` }, { status: 422 });
      }
    }
    patch.paper_cbts = Object.fromEntries(verifiedEntries);
  }

  try {
    const updated = await patchStoreSettings(withoutRetiredPaymentSettings(patch));
    if (!updated) {
      return NextResponse.json({ error: "Settings changed during this save. Please try again." }, { status: 409 });
    }
    return NextResponse.json(withoutRetiredPaymentSettings(updated));
  } catch (error) {
    console.error("[admin settings] Save failed:", error);
    return NextResponse.json({ error: "Settings could not be saved." }, { status: 500 });
  }
}
