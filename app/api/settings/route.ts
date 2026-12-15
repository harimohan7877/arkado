import { NextResponse } from "next/server";
import { getPublicSettings } from "@/lib/home-data";

export const dynamic = "force-dynamic";
export const revalidate = 0;
 
import { DEFAULT_SETTINGS } from "@/lib/default-settings";
import { withCurrentDeliveryCopy } from "@/lib/storefront-copy";
import type { Settings } from "@/lib/store-types";

export async function GET() {
  try {
    const data = await getPublicSettings();
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=300",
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
