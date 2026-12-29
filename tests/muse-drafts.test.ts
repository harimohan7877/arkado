import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/muse/drafts/route";
import { GET } from "@/app/api/admin/muse-drafts/route";
const m = vi.hoisted(() => ({ allowed: vi.fn(), insert: vi.fn(), limit: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/muse-kits", () => ({ museToken: () => "token" }));
vi.mock("@/lib/admin-auth", () => ({ verifyAdminSession: () => false }));
vi.mock("@/lib/muse-access", () => ({ museAllowed: m.allowed }));
vi.mock("@/lib/catalog-snapshot", () => ({
  savedKits: () => [{ id: "old", title: "Old kit", exam_id: "10" }],
}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from: m.from } }));
const draft = {
  action: "save",
  slug: "new-kit",
  examId: "10",
  title: "New kit",
  summary: "Science summary",
};
const send = (extra = {}, token = "token") =>
  POST(
    new Request("https://test.example/api/muse/drafts", {
      method: "POST",
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ ...draft, ...extra }),
    })
  );
beforeEach(() => {
  vi.clearAllMocks();
  m.allowed.mockResolvedValue(true);
  m.from.mockReturnValue({
    insert: m.insert,
    select: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    limit: m.limit,
  });
  m.limit.mockResolvedValue({ data: [] });
  m.insert.mockResolvedValue({ error: null });
});
it("requires scoped credentials and separate admin authentication", async () => {
  expect((await send({}, "bad")).status).toBe(401);
  m.allowed.mockResolvedValue(false);
  expect((await send()).status).toBe(403);
  expect((await GET(new NextRequest("https://test.example/"))).status).toBe(401);
  expect(m.from).not.toHaveBeenCalled();
});
it("rejects unexpected fields, oversized requests, and conflicting kits", async () => {
  expect((await send({ price: 1 })).status).toBe(400);
  expect((await send({ summary: "a".repeat(4200) })).status).toBe(413);
  expect((await send({ slug: "old" })).status).toBe(409);
  expect((await send({ examId: "44" })).status).toBe(422);
  expect(m.from).not.toHaveBeenCalled();
});
it("previews without writing and repeats without duplication", async () => {
  expect((await send({ action: "preview" })).status).toBe(200);
  expect(m.insert).not.toHaveBeenCalled();
  expect((await send()).status).toBe(201);
  m.limit.mockResolvedValue({ data: [{ ...draft, exam_id: "10" }] });
  expect((await send()).status).toBe(200);
  expect((await send({ summary: "Different content" })).status).toBe(409);
  expect(m.insert).toHaveBeenCalledTimes(1);
  expect(m.from.mock.calls.flat().every((v) => v === "arkado_muse_drafts")).toBe(true);
});
