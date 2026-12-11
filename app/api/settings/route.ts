import { NextResponse } from "next/server";
import { getStoreData } from "@/lib/store-data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
 
import { DEFAULT_SETTINGS } from "@/lib/default-settings";
import { withCurrentDeliveryCopy } from "@/lib/storefront-copy";
import type { Settings } from "@/lib/store-types";

export async function GET() {
  try {
    const data = await getStoreData<Settings>("settings", "data/settings.json", DEFAULT_SETTINGS as unknown as Settings);
    return NextResponse.json(withCurrentDeliveryCopy(data || DEFAULT_SETTINGS as unknown as Settings), {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    console.error("[settings] Load error:", err);
    return NextResponse.json(withCurrentDeliveryCopy(DEFAULT_SETTINGS as unknown as Settings), {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  }
}
