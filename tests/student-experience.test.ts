import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/search-suggest/route";
import { PUT } from "@/app/api/admin/courses/[id]/route";
import {
  getPublicCatalog,
  readAdminKit,
  saveCatalogueCourse,
  saveUploadedHtmlFile,
} from "@/lib/store-data";
import { buildFeaturedCourses, buildNewArrivalCourses } from "@/lib/home-data";
import { matchesKit, searchTerms, suggestQuery } from "@/lib/discovery";
import { studentCopy, studentDefaults, validSample } from "@/lib/student-ui";
import { restoreAttempt } from "@/lib/study-progress";
import { finalItemPrice } from "@/lib/sale-pricing";

vi.mock("@/lib/store-data", () => ({
  coverToR2: (url:string)=>url,
  getPublicCatalog: vi.fn(),
  isFallbackCatalog: vi.fn(() => false),
  readAdminKit: vi.fn(),
  getStoreData: vi.fn(),
  saveCatalogueCourse: vi.fn(),
  saveUploadedHtmlFile: vi.fn(),
}));
vi.mock("@/lib/admin-auth", () => ({ verifyAdminSession: vi.fn(async () => true) }));
vi.mock("@/lib/deliver-order", () => ({ isRealDriveLink: vi.fn(() => false) }));

const kit = {
  id: "ntpc",
  title: "RRB NTPC Graduate",
  exam_id: 123,
  price: 49,
  is_active: true,
  drive_url: "paid",
};
const off = { ...kit, id: "hidden", is_active: false };
async function search(query: string) {
  return (await GET(new Request("http://localhost/api/search-suggest?" + query))).json();
}
describe("Student discovery", () => {
  it("filters and sorts before pagination and leaves suggestions alone", async () => {
    const kits = Array.from({length: 50}, (_, i) => ({
      ...kit, id: String(i), title: i % 2 ? "NTPC Full Mock Tests" : "NTPC Notes", price: i + 1,
    }));
    vi.mocked(getPublicCatalog).mockResolvedValue(kits);
    const grid = await search("view=grid&kind=mock&sort=high&page=2");
    expect(grid.total).toBe(25);
    expect(grid.kits.map((k: typeof kit) => k.price)).toEqual([2]);
    expect((await search("q=ntpc&kind=mock")).total).toBe(50);
  });
  it("does not revive an inactive pinned product or expose the order download", () => {
    const config = { featured_exams: [off, kit], new_arrivals: [off, kit] };
    for (const build of [buildFeaturedCourses, buildNewArrivalCourses]) {
      const cards = build([off, kit], config);
      expect(cards.map((k) => k.id)).toEqual(["ntpc"]);
      expect(cards[0]).not.toHaveProperty("drive_url");
    }
  });
  it("returns a free test and kit together for a Hindi query", async () => {
    vi.mocked(getPublicCatalog).mockResolvedValueOnce([off, kit]);
    const results = await search("q=आरआरबी+एनटीपीसी");
    expect(results.total).toBe(1);
    expect(results.kits[0].exam_id).toBe("123");
    expect(results.kits[0]).not.toHaveProperty("drive_url");
    expect(results.mocks[0].id).toBe("rrb-ntpc");
    expect(results.mocks.map((m: { name: string }) => m.name)).toEqual([
      "RRB NTPC Graduate CBT 1", "RRB NTPC Undergraduate", "RRB NTPC Graduate",
    ]);
  });
  it("keeps SSC separate from JSSC and banking separate from Railway", () => {
    expect(matchesKit({ title: "JSSC CGL" }, searchTerms("SSC"))).toBe(false);
    expect(matchesKit({ title: "IBPS RRB Clerk" }, searchTerms("रेलवे"))).toBe(false);
    expect(matchesKit({ title: "RRB NTPC" }, searchTerms("रेलवे"))).toBe(true);
    expect(suggestQuery(["rajashtan"])).toBe("rajasthan");
  });
  it("paginates without overlap and only returns a small suggestion list", async () => {
    vi.mocked(getPublicCatalog).mockResolvedValue(
      Array.from({ length: 26 }, (_, i) => ({ ...kit, id: String(i) }))
    );
    expect((await search("q=rrb")).kits).toHaveLength(5);
    const a = await search("view=grid&page=1");
    const b = await search("view=grid&page=2");
    expect(a.kits).toHaveLength(24);
    expect(b.kits).toHaveLength(2);
    expect(new Set([...a.kits, ...b.kits].map((k) => k.id)).size).toBe(26);
  });
  it("loads just six active shelf summaries, with recent kits in user order", async () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ ...kit, id: String(i) }));
    vi.mocked(getPublicCatalog).mockResolvedValue([off, ...items]);
    const shelf = await search("view=shelf&exam=123");
    expect(shelf.total).toBe(8);
    expect(shelf.kits).toHaveLength(6);
    expect(shelf.kits[0]).toEqual({ id: "0", title: kit.title });
    const recent = await search("view=shelf&recent=4&recent=hidden&recent=2&recent=4");
    expect(recent.kits.map((k: { id: string }) => k.id)).toEqual(["4", "2"]);
  });
  it("still offers the free practice set on a failed catalogue read", async () => {
    vi.mocked(getPublicCatalog).mockRejectedValueOnce(new Error("offline"));
    const results = await search("q=rrb+ntpc");
    expect(results.failed).toBe(true);
    expect(results.mocks[0].id).toBe("rrb-ntpc");
  });
  it("restores only answers belonging to the same mock and valid option set", () => {
    const data = { version: "1", answers: { 0: 2 }, review: [0], current: 1, deadline: 100 };
    expect(restoreAttempt(data, 20, "1")).toEqual(data);
    expect(restoreAttempt(data, 20, "2")).toBeNull();
    expect(restoreAttempt({ ...data, answers: { 0: 4 } }, 20, "1")).toBeNull();
    expect(restoreAttempt({ ...data, review: [20] }, 20, "1")).toBeNull();
  });
  it("uses the admin text override but preserves defaults for whitespace", () => {
    const copy = studentCopy({
      homepage: { discovery_hero: { heading: "  My exam  ", guest: " " } },
    } as Parameters<typeof studentCopy>[0]);
    expect(copy.heading).toBe("My exam");
    expect(copy.guest).toBe(studentDefaults.guest);
  });
  it("rejects placeholder Drive URLs", () => {
    expect(validSample("https://drive.google.com/")).toBe(false);
    expect(validSample("https://drive.google.com/drive/u/0/home")).toBe(false);
    expect(validSample("https://drive.google.com/file/d/sample/view")).toBe(true);
  });
  it("calculates a multi-selection per kit without re-discounting a bundle", () => {
    expect([kit, { ...kit, id: "second" }].reduce((sum, k) => sum + finalItemPrice(k, 10), 0)).toBe(
      88
    );
    expect(finalItemPrice({ id: "bundle-test", price: 88 }, 10)).toBe(88);
  });
});
describe("Admin CBT preview", () => {
  const url = "/mock-tests/ntpc.html";
  async function update(form: FormData) {
    vi.mocked(readAdminKit).mockResolvedValueOnce(
      {
        ...kit,
        demo_html_mock_url: url,
        verified_demo_html_mock_url: url,
        demo_html_mock_enabled: true,
      },
    );
    return PUT(
      new NextRequest("http://localhost/api/admin/courses/ntpc", { method: "PUT", body: form }),
      { params: Promise.resolve({ id: "ntpc" }) }
    );
  }
  it("blocks saving when the new HTML could not be stored", async () => {
    vi.mocked(saveUploadedHtmlFile).mockResolvedValueOnce("");
    const form = new FormData();
    form.append("mock_html_file", new Blob(["test"]), "test.html");
    expect((await update(form)).status).toBe(502);
    expect(saveCatalogueCourse).not.toHaveBeenCalled();
  });
  it("keeps approval for a formatting-only ID change and clears it for a different preview", async () => {
    const form = new FormData();
    form.set("exam_id", "123");
    expect((await (await update(form)).json()).verified_demo_html_mock_url).toBe(url);
    form.set("demo_html_mock_url", "/mock-tests/changed.html");
    expect((await (await update(form)).json()).verified_demo_html_mock_url).toBe("");
  });
});
