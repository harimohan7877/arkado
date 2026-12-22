import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NormalizedOrder, DeliveryResult } from "@/lib/deliver-order";

/**
 * Atomic delivery claim (Fix B) — the webhook and the status check can
 * run completePhonePeOrder concurrently. The conditional Supabase update
 * in claimDelivery is the single atomic step: exactly one runner's
 * update matches rows, the loser gets zero rows and must send nothing.
 *
 * The fake Supabase client below simulates PostgREST conditional-update
 * atomicity in memory: the first claim wins, later claims match zero
 * rows, and later order reads see delivery_status 'processing' until accepted.
 */

// ---- Types for the fake Supabase client ----
type QueryResult = { data: unknown; error: { message: string } | null; status?: number };

interface FakeUpdateChain {
  eq?: () => FakeUpdateChain;
  select?: () => Promise<QueryResult>;
  or: () => FakeUpdateChain;
  in: () => { select: () => Promise<QueryResult> };
  then: (resolve: (value: unknown) => void) => void;
}

interface FakeSupabaseClient {
  from: (table: string) => {
    select: () => { eq: () => Promise<QueryResult> };
    update: () => FakeUpdateChain;
  };
}

// ---- Hoisted fakes (vi.mock factories run before imports) ----
const { db, makeFakeSupabase, deliverOrderMock, sendPendingLinkEmailMock } =
  vi.hoisted(() => {
    function makeFakeSupabase(opts: {
      orderRows: Array<Record<string, unknown>>;
      claimError?: string;
      lookupStatus?: number;
    }): { client: FakeSupabaseClient } {
      let claimed = false;
      let processing = false;
      const query = {
        select: () => ({
          eq: async (): Promise<QueryResult> => opts.lookupStatus ? {
            data: null,
            status: opts.lookupStatus,
            error: { message: "private error payload" },
          } : ({
            data: opts.orderRows.map((r) => ({
              ...r,
              delivery_status: processing ? "processing" : r.delivery_status,
            })),
            error: null,
          }),
        }),
        update: (): FakeUpdateChain => {
          const chain: FakeUpdateChain = {
            or: () => chain,
            eq: () => chain,
            select: async () => ({data:[{id:"test"}],error:null}),
            in: () => ({
              select: async (): Promise<QueryResult> => {
                if (opts.claimError)
                  return { data: null, error: { message: opts.claimError } };
                if (claimed) return { data: [], error: null };
                claimed = true;
                processing = true;
                return {
                  data: [{ razorpay_order_id: opts.orderRows[0]?.razorpay_order_id }],
                  error: null,
                };
              },
            }),
            // Thenable so `await .update().or()` resolves (syncOrderState path).
            then: (resolve: (value: unknown) => void) =>
              resolve({ data: [], error: null }),
          };
          return chain;
        },
      };
      return { client: { from: () => query } };
    }
    const db = { fake: makeFakeSupabase({ orderRows: [] }) };
    return {
      db,
      makeFakeSupabase,
      deliverOrderMock: vi.fn(),
      sendPendingLinkEmailMock: vi.fn(),
    };
  });

vi.mock("@/lib/supabase", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/supabase")>();
  return {
    ...orig,
    supabaseAdmin: {
      from: (table: string) => db.fake.client.from(table),
    } as unknown as typeof orig.supabaseAdmin,
  };
});

const kitUrl = "https://drive.google.com/file/d/REAL123/view";
const orderId = "ARK-2026-TEST0001";

const courses = [
  { id: "kit-a", slug: "kit-a", title: "Kit A", drive_url: kitUrl, is_active: true },
];

const orderRow: Record<string, unknown> = {
  razorpay_order_id: orderId,
  id: orderId,
  customer_name: "Test User",
  customer_email: "test@example.com",
  customer_phone: "9876543210",
  product_id: "kit-a",
  course_title: "Kit A",
  amount: 99,
  drive_url: "",
  items: [{ id: "kit-a", title: "Kit A", price: 99, drive_url: kitUrl }],
  delivery_mode: "both",
  payment_status: "pending",
  delivery_status: "pending",
  created_at: new Date().toISOString(),
};

vi.mock("@/lib/store-data", () => ({
  getStoreData: vi.fn(async (key: string) => (key === "courses" ? courses : [])),
  setStoreData: vi.fn(async () => true),
}));

vi.mock("@/lib/phonepe", () => ({
  rupeesToPaisa: (rupees: number) => Math.round(rupees * 100),
  getPhonePeOrderStatus: vi.fn(async () => ({
    state: "COMPLETED",
    transactionId: "TXN123",
    amount: 9900,
  })),
}));

vi.mock("@/lib/notify", () => ({
  notifyAdminNewOrder: vi.fn(async () => true),
}));

vi.mock("@/lib/deliver-order", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/deliver-order")>();
  return {
    ...orig,
    deliverOrder: deliverOrderMock as unknown as typeof orig.deliverOrder,
    sendPendingLinkEmail:
      sendPendingLinkEmailMock as unknown as typeof orig.sendPendingLinkEmail,
  };
});

import { notifyAdminNewOrder } from "@/lib/notify";
import { completePhonePeOrder, claimDelivery } from "@/lib/order-completion";

type SupabaseClientType = Parameters<typeof claimDelivery>[2];
const asSupabaseClient = (c: FakeSupabaseClient): SupabaseClientType =>
  c as unknown as SupabaseClientType;

describe("claimDelivery — unit", () => {
  function claimClient(result: QueryResult): FakeSupabaseClient {
    return {
      from: () => ({
        select: () => ({
          eq: async (): Promise<QueryResult> => ({ data: [], error: null }),
        }),
        update: (): FakeUpdateChain => {
          const chain: FakeUpdateChain = {
            or: () => chain,
            in: () => ({ select: async (): Promise<QueryResult> => result }),
            then: (resolve: (value: unknown) => void) =>
              resolve({ data: [], error: null }),
          };
          return chain;
        },
      }),
    };
  }

  it("claims when rows match", async () => {
    const client = claimClient({
      data: [{ razorpay_order_id: orderId }],
      error: null,
    });
    await expect(
      claimDelivery(orderId, true, asSupabaseClient(client))
    ).resolves.toEqual({
      claimed: true,
    });
  });

  it("loses when zero rows match (already delivered)", async () => {
    const client = claimClient({ data: [], error: null });
    await expect(
      claimDelivery(orderId, true, asSupabaseClient(client))
    ).resolves.toEqual({
      claimed: false,
    });
  });

  it("surfaces a DB error instead of claiming", async () => {
    const client = claimClient({ data: null, error: { message: "db down" } });
    await expect(
      claimDelivery(orderId, true, asSupabaseClient(client))
    ).resolves.toEqual({
      claimed: false,
      error: "db down",
    });
  });

  it("skips Supabase entirely for a JSON-only order", async () => {
    const throwing: FakeSupabaseClient = {
      from: () => {
        throw new Error("must not touch Supabase");
      },
    };
    await expect(
      claimDelivery(orderId, false, asSupabaseClient(throwing))
    ).resolves.toEqual({
      claimed: true,
    });
  });
});

describe("completePhonePeOrder — concurrent webhook + status check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deliverOrderMock.mockImplementation(
      async (order: NormalizedOrder): Promise<DeliveryResult> => ({
        ok: true,
        messageId: "test-msg-1",
        kits: [{ title: "Kit A", drive_url: kitUrl }],
        order,
        alreadyDelivered: false,
        })
    );
    sendPendingLinkEmailMock.mockImplementation(async () => ({
      ok: true,
      messageId: "test-msg-2",
    }));
  });

  it("reconciles a missing callback without sending twice alongside a webhook", async () => {
    db.fake = makeFakeSupabase({ orderRows: [orderRow] });
    await Promise.all([completePhonePeOrder(orderId,{recovery:true}),completePhonePeOrder(orderId)]);
    expect(deliverOrderMock).toHaveBeenCalledTimes(1);
    expect(notifyAdminNewOrder).toHaveBeenCalledTimes(1);
  });

  it("recovers a paid gateway result from a pending order", async () => {
    db.fake = makeFakeSupabase({ orderRows: [orderRow] });
    expect(await completePhonePeOrder(orderId,{recovery:true})).toMatchObject({ok:true,state:"COMPLETED"});
    expect(deliverOrderMock).toHaveBeenCalledTimes(1);
  });

  it.each(["processing","delivered","pending_link"])("never retries %s during recovery", async delivery_status => {
    db.fake=makeFakeSupabase({orderRows:[{...orderRow,delivery_status,payment_status:"paid"}]});
    await completePhonePeOrder(orderId,{recovery:true});
    expect(deliverOrderMock).not.toHaveBeenCalled();
    expect(notifyAdminNewOrder).not.toHaveBeenCalled();
  });

  it("two concurrent completions email exactly once", async () => {
    db.fake = makeFakeSupabase({ orderRows: [orderRow] });
    const [r1, r2] = await Promise.all([
      completePhonePeOrder(orderId),
      completePhonePeOrder(orderId),
    ]);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r1.state).toBe("COMPLETED");
    expect(r2.state).toBe("COMPLETED");
    expect(deliverOrderMock).toHaveBeenCalledTimes(1);
    expect(notifyAdminNewOrder).toHaveBeenCalledTimes(1);
    expect(sendPendingLinkEmailMock).not.toHaveBeenCalled();
  });

  it("distinguishes an unavailable order lookup from a missing order and scrubs the error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      db.fake = makeFakeSupabase({ orderRows: [], lookupStatus: 402 });
      const result = await completePhonePeOrder(orderId);
      expect(result).toMatchObject({ ok: false, state: "UNKNOWN", unavailable: true });
      expect(result.error).toContain("temporarily unavailable");
      expect(log).toHaveBeenCalledWith(JSON.stringify({
        component: "arkado_commerce",
        event: "order_lookup_failed",
        stage: "order_lookup",
        httpStatus: 402,
      }));
      expect(JSON.stringify(log.mock.calls)).not.toContain("private error payload");
      expect(deliverOrderMock).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("moves a paid order to the existing recovery result when SMTP fails", async () => {
    db.fake = makeFakeSupabase({ orderRows: [orderRow] });
    deliverOrderMock.mockResolvedValueOnce({ ok: false, status: 502, error: "private SMTP details" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await completePhonePeOrder(orderId);
      expect(result).toMatchObject({ ok: true, state: "COMPLETED", pendingLink: true });
      expect(JSON.stringify(log.mock.calls)).toContain("delivery_email_failed");
      expect(JSON.stringify(log.mock.calls)).not.toContain("private SMTP details");
    } finally {
      log.mockRestore();
    }
  });

  it("logs a failed admin alert without failing student delivery", async () => {
    db.fake = makeFakeSupabase({ orderRows: [orderRow] });
    vi.mocked(notifyAdminNewOrder).mockResolvedValueOnce(false);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await completePhonePeOrder(orderId)).toMatchObject({ok:true, pendingLink:false});
      expect(JSON.stringify(log.mock.calls)).toContain("admin_email_failed");
      expect(deliverOrderMock).toHaveBeenCalledTimes(1);
    } finally { log.mockRestore(); }
  });

  it("never sends from a stale pending backup during a primary outage", async () => {
    const {getStoreData} = await import("@/lib/store-data");
    vi.mocked(getStoreData).mockResolvedValueOnce([{...orderRow,order_id:orderId}]);
    db.fake = makeFakeSupabase({orderRows:[],lookupStatus:503});
    expect(await completePhonePeOrder(orderId)).toMatchObject({ok:false,unavailable:true});
    expect(deliverOrderMock).not.toHaveBeenCalled();
    expect(notifyAdminNewOrder).not.toHaveBeenCalled();
  });

  it("keeps ambiguous post-SMTP persistence failures out of resend flow", async () => {
    db.fake = makeFakeSupabase({orderRows:[orderRow]});
    deliverOrderMock.mockResolvedValueOnce({ok:false,status:503,error:"SMTP accepted"});
    expect(await completePhonePeOrder(orderId)).toMatchObject({ok:false,state:"UNKNOWN"});
    expect(sendPendingLinkEmailMock).not.toHaveBeenCalled();
  });

  it("reports processing as paid but pending and does not send again", async () => {
    db.fake = makeFakeSupabase({ orderRows: [{ ...orderRow, payment_status: "paid", delivery_status: "processing" }] });
    const r = await completePhonePeOrder(orderId);
    expect(r).toMatchObject({ ok: true, state: "COMPLETED", pendingLink: true });
    expect(r.deliveredItems).toBeUndefined();
    expect(deliverOrderMock).not.toHaveBeenCalled();
  });

  it("claim DB error returns UNKNOWN and sends nothing", async () => {
    db.fake = makeFakeSupabase({ orderRows: [orderRow], claimError: "db down" });
    const r = await completePhonePeOrder(orderId);
    expect(r.ok).toBe(false);
    expect(r.state).toBe("UNKNOWN");
    expect(deliverOrderMock).not.toHaveBeenCalled();
    expect(sendPendingLinkEmailMock).not.toHaveBeenCalled();
  });
});

describe("gateway payment reconciliation", () => {
  it.each([
    { amount: 9800, merchantOrderId: orderId },
    { amount: 9900, merchantOrderId: "OTHER-ORDER" },
  ])("does not acknowledge or deliver a mismatched payment (%j)", async (fields) => {
    const { getPhonePeOrderStatus } = await import("@/lib/phonepe");
    vi.mocked(getPhonePeOrderStatus).mockResolvedValueOnce({
      state: "COMPLETED", orderId: "GATEWAY-ORDER", ...fields,
    });
    db.fake = makeFakeSupabase({ orderRows: [orderRow] });
    deliverOrderMock.mockClear();
    const result = await completePhonePeOrder(orderId);
    expect(result).toMatchObject({ok: false, state: "UNKNOWN"});
    expect(deliverOrderMock).not.toHaveBeenCalled();
  });
});
