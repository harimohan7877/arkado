import { describe, it, expect } from "vitest";
import { campaignLink, paidBySource } from "@/lib/campaigns";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { savedKits } from "@/lib/catalog-snapshot";
import { practiceForExam, publicSample, recommendedKit } from "@/lib/practice-links";

describe("Exam discovery and campaign attribution", () => {
  it("matches each practice paper to a published kit and back", async () => {
    const kits = await savedKits();
    for (const mock of FREE_MOCKS) {
      const kit = recommendedKit(mock, kits);
      expect(kit?.sample).toMatch(/^https:/);
      const row = kits.find(k => "/course/"+k.slug === kit?.href)!;
      expect(practiceForExam(String(row.exam_id))).toBe("/free-mock-tests/"+mock.id);
      expect(recommendedKit(mock,[{...row, is_active:false}])).toBeUndefined();
      expect(recommendedKit(mock,[{...row, exam_id:"unrelated"}])).toBeUndefined();
    }
    expect(publicSample({sample_pdf_url:"https://drive.google.com/drive/folders/123"})).toBeUndefined();
    expect(publicSample({sample_pdf_url:"https://other.example/test.pdf"})).toBeUndefined();
  });

  it("only builds public Arkado links and drops previous query strings", () => {
    expect(campaignLink("/exams/ssc-cgl?old=1#top","instagram","reel_1")).toBe(
      "https://www.arkado.store/exams/ssc-cgl?utm_source=instagram&utm_medium=social&utm_campaign=reel_1");
    for (const path of ["https://elsewhere.com/exams/x", "/ranjeet/admin", "/api/orders", "//example.com/course/x"]) {
      expect(campaignLink(path,"facebook","kit")).toBe("");
    }
  });

  it("counts each paid order once, without guessing the source", () => {
    const row = {order_id:"a", amount:99, utm_source:"YouTube", payment_status:"paid"};
    expect(paidBySource([row,row,{...row,order_id:"b",payment_status:"pending"},
      {...row,order_id:"c",payment_status:"failed"},{...row,order_id:"d",utm_source:"",amount:49}]))
      .toEqual([["youtube",{count:1,amount:99}],["Unattributed",{count:1,amount:49}]]);
  });
});
