import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const tables = vi.hoisted(() => vi.fn());
const listing = vi.hoisted(() => vi.fn(async () => ({ data: [] })));
const fixture = vi.hoisted(() => ({ fallback: "", count: 0 as number | null, orders: [] as Record<string, unknown>[] }));
vi.mock("@/lib/admin-auth", () => ({ verifyAdminSession: async () => true }));
vi.mock("@/lib/store-data", () => ({
  getStoreData: async (key: string,_path:string,_default:unknown,opts:{onRead:(info:object)=>void}) => {
    opts.onRead({source:fixture.fallback===key?"snapshot":"primary",timestamp:Date.now()});
    return key==="orders"?fixture.orders:[];
  },
}));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: {
    from: (table: string) => ({
      table: tables(table),
      select: () => ({
        count: fixture.count,

      }),
    }),
    storage: { from: () => ({ list: listing }) },
  },
}));

import { GET } from "@/app/api/admin/stats/route";

describe("admin delivery alerts", () => {
  it("suppresses unverified alerts during an outage or a fallback size mismatch", async () => {
    try {
      for (const count of [null, 123]) {
        fixture.count = count;
        const response = await GET(new NextRequest("http://localhost/api/admin/stats"));
        expect(await response.json()).toMatchObject({ incomplete: true, alerts: null });
      }
    } finally {
      fixture.count = 0;
    }
  });

  it("keeps real pending deliveries when only the catalogue falls back to an equally sized snapshot",async()=>{
    fixture.fallback="courses";
    fixture.orders=[{payment_status:"paid",delivery_status:"pending_link",order_id:"later",created_at:"2026-12-15T05:40:00Z"},{payment_status:"paid",delivery_status:"pending",order_id:"first",created_at:"2026-12-15T05:20:00Z"}];
    try{
      const data=await (await GET(new NextRequest("http://localhost/api/admin/stats"))).json();
      expect(data).toMatchObject({incomplete:true,coursesReady:false,ordersReady:true});
      expect(data.alerts.undeliveredPaid.items[0].order_id).toBe("first");
    }finally{fixture.fallback="";fixture.orders=[]}
  });

  it("counts paid delivery work including processing before limiting the preview", async () => {
    fixture.orders = [
      ...Array.from({ length: 11 }, (_, i) => ({
        order_id: `test-${i}`, payment_status: "paid", delivery_status: "pending_link",
      })),
      { order_id: "in-flight", payment_status: "paid", delivery_status: "processing" },
      { order_id: "processing", payment_status: "paid", delivery_status: "pending" },
      { order_id: "delivered", payment_status: "paid", delivery_status: "delivered" },
      { order_id: "unpaid", payment_status: "pending", delivery_status: "pending" },
    ];
    const response = await GET(new NextRequest("http://localhost/api/admin/stats"));
    const result = await response.json();

    expect(result).not.toHaveProperty("visitors");
    expect(tables).not.toHaveBeenCalledWith("page_views");
    expect(listing).toHaveBeenCalledTimes(1);
    expect(result.pendingDelivery).toBe(13);
    expect(result.alerts.undeliveredPaid.count).toBe(13);
    expect(result.alerts.undeliveredPaid.items).toHaveLength(10);
  });
});
