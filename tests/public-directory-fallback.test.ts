import { expect, it, vi } from "vitest";
import { getPublicExamDirectory } from "@/lib/exam-directory";
import { examSlug } from "@/lib/exam-slug";

const from = vi.hoisted(() => vi.fn(() => ({
  select: () => ({ order: async () => ({ error: { code: "offline" } }) }),
})));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: { from } }));
vi.mock("next/cache", () => ({ unstable_cache: (read: unknown) => read }));

it("serves the complete public directory on group failure without querying settings", async () => {
  const { categories, exams, source } = await getPublicExamDirectory();
  expect(source).toBe("snapshot");
  expect(categories.length).toBeGreaterThanOrEqual(59);
  expect(exams.length).toBeGreaterThanOrEqual(638);
  expect(new Set(exams.map(examSlug)).size).toBe(exams.length);
  expect(categories.flatMap(c => c.exam_ids)).toHaveLength(exams.length);
  expect(from.mock.calls).toEqual([["marketplace_groups"]]);
});
