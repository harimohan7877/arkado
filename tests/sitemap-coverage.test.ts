import { afterEach, expect, it, vi } from "vitest";
import { checkDirectory } from "@/lib/sitemap-coverage";
import { findCourseById, findExamById } from "@/lib/seo";
import { savedDirectory } from "@/lib/directory-snapshot";
import { examSlug, findExamBySlug } from "@/lib/exam-slug";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { StudyKit } from "@/lib/store-types";

const kits: StudyKit[] = JSON.parse(gunzipSync(readFileSync("data/public-kits.json.gz")).toString());
const categories = await savedDirectory();
const exams = categories.flatMap(c => (c.boards ?? []).flatMap(b =>
  (b.exams ?? []).map(e => ({ ...e, category_id: c.id, id: String(e.id) }))));

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("matches the entire bundled inventory and detects truncated trees and collisions", () => {
  expect(exams.length).toBeGreaterThanOrEqual(638);
  expect(categories.length).toBeGreaterThanOrEqual(59);
  expect(kits.length).toBeGreaterThanOrEqual(4795);
  expect(Object.values(checkDirectory(kits, exams, categories)).every(n => n === 0)).toBe(true);
  expect(checkDirectory(kits, exams.slice(0,5), categories).missingExams).toBe(exams.length - 5);
  expect(checkDirectory(kits, [...exams, exams[0]], categories)).toMatchObject({
    duplicateExamIds: 1, duplicateExamPaths: 1,
  });
  expect(checkDirectory(kits, exams, []).orphanExams).toBe(exams.length);
});

it("keeps all exam ids separate from products, even with an exam-prefixed product", () => {
  const rows = [...kits, { ...kits[0], id: "exam-4004", slug: "other-kit" }];
  for (const e of exams) {
    expect(findCourseById(rows, e.id)).toBeUndefined();
    expect(findExamBySlug(exams, e.id)).toBe(e);
  }
  expect(findCourseById(rows, "exam-4004")?.slug).toBe("other-kit");
  for (const id of ["4004", "5115", "3009"]) expect(findExamById(exams, id)?.id).toBe(id);
  expect(findExamById([{ id: "5115", slug: "4004" }, { id: "4004" }], "4004")?.id).toBe("4004");
  for (const row of kits.filter(k => k.slug !== k.id)) {
    expect(findCourseById(kits, row.slug)).toBe(row);
    expect(findCourseById(kits, row.id)).toBe(row);
  }
});

it("keeps both sets of kits reachable and preserves existing owners", () => {
  const routes = new Map(exams.map(e => [examSlug(e), e.id]));
  expect(routes.size).toBe(exams.length);
  for (const [first, second] of [["8010","8438"],["8011","8439"],["8013","8441"],
    ["8228","8229"],["8007","8427"],["5307","8428"]]) {
    const original = examSlug(exams.find(e => e.id === first)!);
    expect(routes.get(original)).toBe(first);
    expect(routes.get(original + "-" + second)).toBe(second);
    expect(examSlug({ ...exams.find(e => e.id === second)!, slug: "admin-choice" })).toBe("admin-choice");
  }
  expect(routes.get("rajasthan-stenographer-notes-mcq-books")).toBe("5473");
  expect(routes.get("rajasthan-hc-stenographer-notes-mcq-books")).toBe("5115");
  expect(routes.get("rajasthan-pashu-parichar-notes-mcq-books")).toBe("5426");
});

it("blocks a truncated backup on production build and ISR, accepts full coverage", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  const read = vi.fn().mockResolvedValue({ categories, exams: exams.slice(0,5), source: "snapshot" });
  vi.doMock("@/lib/exam-directory", () => ({ getPublicExamDirectory: read }));
  vi.doMock("@/lib/seo", async () => ({
    ...await vi.importActual<typeof import("@/lib/seo")>("@/lib/seo"),
    fetchCoursesServer: async () => kits,
  }));
  vi.doMock("@/lib/blog", () => ({ fetchActiveBlogPostsServer: async () => [] }));
  const { default: sitemap } = await import("@/app/sitemap");
  for (const phase of ["phase-production-build", "phase-production-server"]) {
    vi.stubEnv("NEXT_PHASE", phase);
    await expect(sitemap()).rejects.toThrow("Incomplete sitemap");
  }
  read.mockResolvedValue({ categories, exams, source: "snapshot" });
  const paths = (await sitemap()).map(r => new URL(r.url).pathname);
  expect(new Set(paths).size).toBe(paths.length);
  expect(paths.filter(p => p.startsWith("/course/"))).toHaveLength(kits.length);
  expect(paths.filter(p => p.startsWith("/exams/"))).toHaveLength(exams.length);
  expect(paths.filter(p => p.startsWith("/category/"))).toHaveLength(categories.length);
});
