import { describe, expect, it } from "vitest";
import { isPaperCbtKey, kitCbt, listPaperCbts, paginationNumbers, parsePaperCbt } from "@/lib/free-mocks/papers";

const prelims = { title: "Sample Prelims", href: "/mock-tests/prelims.html", language: "bilingual" } as const;
const mains = { title: "Sample Mains", href: "/mock-tests/mains.html", language: "hi" } as const;

describe("verified paper CBTs", () => {
  const registry = { "exam:10:prelims": prelims, "exam:10:mains": mains };

  it("reuses an approved paper across its kits without inferring a missing stage", () => {
    for (const id of ["subject-kit", "mock-pack"]) {
      expect(kitCbt({ id, exam_id: 10, cbt_paper_code: "mains" }, registry).paper).toEqual(mains);
    }
    expect(kitCbt({ exam_id: "10", cbt_paper_code: "prelims" }, registry).paper).toEqual(prelims);
    expect(kitCbt({ exam_id: "10" }, registry).paper).toBeNull();
    expect(kitCbt({ exam_id: "11", cbt_paper_code: "prelims" }, registry).paper).toBeNull();
    expect(kitCbt({ exam_id: "10", cbt_paper_code: "mains", is_active: false }, registry).paper).toBeNull();
  });

  it("uses the exact exam-wide entry and preserves dedicated subject previews", () => {
    const subject = "/mock-tests/subject.html";
    const kit = { exam_id: "10", demo_html_mock_enabled: true, demo_html_mock_url: subject, verified_demo_html_mock_url: subject };
    const entries = { "exam:10": mains };
    expect(kitCbt(kit, entries)).toEqual({ paper: mains, subject });
    expect(kitCbt({ ...kit, cbt_paper_code: "mains" }, entries)).toEqual({ paper: null, subject });
  });

  it("rejects invalid paths and keys and lists each verified file once", () => {
    expect(parsePaperCbt({ ...mains, href: "https://wrong.test/mock-tests/mains.html" })).toBeNull();
    expect(isPaperCbtKey("exam:10:")).toBe(false);
    expect(isPaperCbtKey("__proto__")).toBe(false);
    expect(listPaperCbts({ ...registry, "exam:11": mains })).toEqual([mains, prelims]);
  });

  it("keeps page links bounded and includes the current page", () => {
    expect(paginationNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(paginationNumbers(1, 40)).toEqual([1, 2, 3, 4, "end-gap", 40]);
    expect(paginationNumbers(20, 40)).toEqual([1, "start-gap", 19, 20, 21, "end-gap", 40]);
    expect(paginationNumbers(40, 40)).toEqual([1, "start-gap", 37, 38, 39, 40]);
  });
});
