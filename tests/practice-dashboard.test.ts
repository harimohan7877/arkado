import { describe, it, expect } from "vitest";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { practiceInfo, recommend, progressFor, accuracy } from "@/lib/practice-dashboard";
const mocks = FREE_MOCKS.map(practiceInfo);
describe("Practice dashboard", () => {
  it("separates exam levels and honours group selection", () => {
    expect(recommend(mocks, "1002", new Set(), "")[0].id).toBe("rajasthan-cet");
    expect(recommend(mocks, "1001", new Set(), "")[0].id).not.toBe("rajasthan-cet");
    expect(recommend(mocks, "5101", new Set(), "Banking").map((m) => m.id)).toEqual([
      "ibps-rrb-clerk",
    ]);
  });
  it("keeps recommendations bounded and prioritises live attempts", () => {
    const cards = recommend(mocks, "", new Set(["rajasthan-cet"]), "");
    expect(cards).toHaveLength(3);
    expect(cards[0].id).toBe("rajasthan-cet");
  });
  it("does not resume stale or expired attempts", () => {
    const m = mocks[0];
    const a = { version: m.version, deadline: 100, current: 0, answers: {}, review: [] };
    expect(progressFor(m, a, null, 90).active).toBe(true);
    expect(progressFor(m, a, null, 100).active).toBe(false);
    expect(progressFor(m, { ...a, version: "old" }, null, 90).deadline).toBeUndefined();
  });
  it("counts attempted questions only, regardless of negative marks", () => {
    expect(accuracy(2, 1)).toBe(67);
    expect(accuracy(0, 1)).toBe(0);
    expect(accuracy(0, 0)).toBeUndefined();
  });
});

import { pinLimit, pinnedExams } from "@/lib/practice-dashboard";
it("keeps only distinct, known exam IDs up to the device limit", () => {
  const ids = Array.from({length:10},(_,i)=>String(i));
  const index: [string,string][] = ids.map(id=>[id,"exam "+id]);
  expect(pinnedExams(["unknown",1,null,"0",...ids],index)).toEqual(ids.slice(0,pinLimit));
  expect(pinnedExams({},index)).toEqual([]);
});
it("respects selected exam and unfinished attempts before pins, then untried tests", () => {
  const pins = ["1002"];
  expect(recommend(mocks,"",new Set(),"",pins)[0].examId).toBe("1002");
  expect(recommend(mocks,"",new Set(["rrb-ntpc"]),"",pins)[0].examId).toBe("5101");
  expect(recommend(mocks,"5001",new Set(["rrb-ntpc"]),"",pins)[0].examId).toBe("5001");
  expect(recommend(mocks,"",new Set(),"",[],new Set([mocks[0].id]))[0].id).not.toBe(mocks[0].id);
});
