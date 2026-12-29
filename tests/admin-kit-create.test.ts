import { PUT } from "@/app/api/admin/courses/[id]/route";
import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/admin/courses/route";
import { createCatalogueCourse, getStoreData, readAdminKit, saveCatalogueCourse, saveUploadedHtmlFile } from "@/lib/store-data";
import { hasIssue, ageMinutes } from "@/lib/admin-queue";
import { listKitDemos } from "@/lib/free-mocks/library";
vi.mock("@/lib/admin-auth", () => ({ verifyAdminSession: async () => true }));
vi.mock("@/lib/deliver-order", () => ({ isRealDriveLink: () => false }));
vi.mock("@/lib/store-data", () => ({
  getStoreData: vi.fn(),
  readAdminKit: vi.fn(),
  createCatalogueCourse: vi.fn(),
  saveCatalogueCourse: vi.fn(),
  saveUploadedHtmlFile: vi.fn(),
}));
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStoreData).mockResolvedValue([]);
  vi.mocked(createCatalogueCourse).mockResolvedValue(true);
});
function send(body: FormData) {
  return POST(new NextRequest("http://localhost/api/admin/courses", { method: "POST", body }));
}
function form() {
  const f = new FormData();
  f.set("title", "RRB Study");
  f.set("slug", "rrb");
  f.set("price", "49");
  f.set("demo_html_mock_enabled", "true");
  f.set("mock_html_file", new Blob(["test"]), "test.html");
  return f;
}
it("reads the create form HTML field, defaults to OFF and avoids invented ratings and page counts", async () => {
  vi.mocked(saveUploadedHtmlFile).mockResolvedValueOnce("/mock-tests/new.html");
  const res = await send(form());
  expect(res.status).toBe(201);
  expect(await res.json()).toMatchObject({
    price: 49,
    original_price: 49,
    is_active: false,
    demo_html_mock_url: "/mock-tests/new.html",
    verified_demo_html_mock_url: "",
    rating: 0,
    rating_count: "",
    pages_count: "",
  });
});
it("refuses duplicate slugs before upload and returns conflict for racing inserts", async () => {
  vi.mocked(getStoreData).mockResolvedValueOnce([{ id: "other", slug: "RRB" }]);
  expect((await send(form())).status).toBe(409);
  expect(saveUploadedHtmlFile).not.toHaveBeenCalled();
  vi.mocked(saveUploadedHtmlFile).mockResolvedValueOnce("/mock-tests/new.html");
  vi.mocked(createCatalogueCourse).mockResolvedValueOnce(false);
  expect((await send(form())).status).toBe(409);
});
it("does not silently set a blank price or save a failed upload", async () => {
  const f = form();
  f.delete("price");
  expect((await send(f)).status).toBe(400);
  vi.mocked(saveUploadedHtmlFile).mockResolvedValueOnce("");
  expect((await send(form())).status).toBe(502);
  expect(createCatalogueCourse).not.toHaveBeenCalled();
});
it("separates shared previews from reviewed actions and hides the missing CET file", () => {
  const demo = {
    id: "one",
    title: "Exam",
    is_active: true,
    demo_html_mock_enabled: true,
    demo_html_mock_url: "/mock-tests/test.html",
  };
  expect(hasIssue(demo, "demo")).toBe(true);
  expect(hasIssue({ ...demo, is_active: false }, "demo")).toBe(false);
  expect(
    listKitDemos([
      demo,
      { ...demo, id: "two" },
      { ...demo, id: "cet", demo_html_mock_url: "/mock-tests/rajasthan-cet-2026-bundle.html" },
    ]).map((k) => k.shared)
  ).toEqual([true, true]);
});
it("uses order age, leaving unknown times unset", () => {
  expect(ageMinutes("bad", 0)).toBeNull();
  expect(ageMinutes("2026-12-15T01:00:00Z", Date.parse("2026-12-15T02:05:00Z"))).toBe(65);
});
it("stops before uploads when the primary catalogue is unavailable", async () => {
  vi.mocked(getStoreData).mockResolvedValueOnce(null);
  expect((await send(form())).status).toBe(503);
  expect(saveUploadedHtmlFile).not.toHaveBeenCalled();
  expect(createCatalogueCourse).not.toHaveBeenCalled();
});
it("edits a known field without replacing server metadata or adding unknown keys", async () => {
  vi.mocked(readAdminKit).mockResolvedValueOnce({ id: "existing", created_at: "original" });
  const request = new NextRequest("http://localhost/api/admin/courses/existing", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "New title", created_at: "other", extra: "ignore" }),
  });
  const response = await PUT(request, { params: Promise.resolve({ id: "existing" }) });
  expect(response.status).toBe(200);
  const saved = await response.json();
  expect(saved).toMatchObject({ title: "New title", created_at: "original" });
  expect(saved).not.toHaveProperty("extra");
});

it("keeps the duplicate-slug guard on a slug rename", async () => {
  vi.mocked(readAdminKit).mockResolvedValueOnce({ id:"existing", slug:"original" });
  vi.mocked(getStoreData).mockResolvedValueOnce([{ id:"other", slug:"taken" }]);
  const request = new NextRequest("http://localhost/api/admin/courses/existing", {
    method:"PUT", headers:{"content-type":"application/json"}, body:JSON.stringify({slug:"Taken"}),
  });
  expect((await PUT(request, {params:Promise.resolve({id:"existing"})})).status).toBe(409);
  expect(saveCatalogueCourse).not.toHaveBeenCalled();
});

it("checks active new kit fields before reading the catalog or uploading assets", async () => {
  const body = form();
  body.set("is_active","true");
  expect((await send(body)).status).toBe(400);
  body.set("exam_id","5001");
  body.set("drive_url","https://drive.google.com/file/d/AbCd12/view");
  body.set("sample_pdf_url","https://drive.google.com/open?id=AbCd12");
  expect((await send(body)).status).toBe(400);
  expect(getStoreData).not.toHaveBeenCalled();
  expect(saveUploadedHtmlFile).not.toHaveBeenCalled();
  body.delete("drive_url");
  vi.mocked(saveUploadedHtmlFile).mockResolvedValueOnce("/mock-tests/new.html");
  expect((await send(body)).status).toBe(201);
  expect(getStoreData).toHaveBeenCalledTimes(1);
});
