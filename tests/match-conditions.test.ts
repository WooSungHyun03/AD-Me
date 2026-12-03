import { describe, expect, it } from "vitest";
import { applyConditions, brandFits, campaignFits, collabFits, noConditions, relaxationNote } from "@/lib/match-conditions";

const campaigns = [
  { id: "a", category: "뷰티", format: "숏폼", budget: 2_000_000 },
  { id: "b", category: "뷰티", format: "제품 리뷰", budget: 500_000 },
  { id: "c", category: "푸드", format: "숏폼", budget: 3_000_000 },
];

describe("match conditions", () => {
  it("returns only items that satisfy every condition", () => {
    const r = applyConditions(campaigns, { category: "뷰티", format: "숏폼", minBudget: 1_000_000 }, campaignFits);
    expect(r).toEqual({ items: [campaigns[0]], relaxed: "none" });
  });
  it("empty conditions keep everything", () => {
    expect(applyConditions(campaigns, noConditions, campaignFits).items).toHaveLength(3);
  });
  it("relaxes format, then budget, then category, and reports it", () => {
    expect(applyConditions(campaigns, { category: "뷰티", format: "라이브 방송", minBudget: 0 }, campaignFits).relaxed).toBe("format");
    const budget = applyConditions(campaigns, { category: "뷰티", format: "라이브 방송", minBudget: 9_000_000 }, campaignFits);
    expect(budget.relaxed).toBe("budget");
    expect(budget.items.map((x) => x.id)).toEqual(["a", "b"]);
    expect(applyConditions(campaigns, { category: "여행", format: "", minBudget: 0 }, campaignFits)).toMatchObject({ relaxed: "category" });
  });
  it("never returns nothing while the list has items; empty list stays empty", () => {
    expect(applyConditions(campaigns, { category: "없는분야", format: "x", minBudget: 99 }, campaignFits).items).toHaveLength(3);
    expect(applyConditions([], noConditions, campaignFits).items).toEqual([]);
  });
  it("collab and brand tests follow the field", () => {
    expect(collabFits({ categories: ["뷰티", "푸드"], format: "숏폼" }, { ...noConditions, category: "푸드" })).toBe(true);
    expect(collabFits({ categories: ["뷰티"], format: "숏폼" }, { ...noConditions, category: "푸드" })).toBe(false);
    expect(brandFits({ industry: "뷰티·화장품", campaignFits: false }, { ...noConditions, category: "뷰티" })).toBe(true);
    expect(brandFits({ industry: "식품", campaignFits: true }, { ...noConditions, category: "뷰티" })).toBe(false);
  });
  it("explains a relaxed run", () => {
    expect(relaxationNote("none", noConditions)).toBeNull();
    expect(relaxationNote("budget", { category: "뷰티", format: "숏폼", minBudget: 1_000_000 })).toContain("최소 예산");
  });
});
