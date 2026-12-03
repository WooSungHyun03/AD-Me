import { describe, expect, it } from "vitest";
import { draftPitch, rankCampaigns, scoreCampaign, type MatchCampaign } from "@/lib/campaign-match";

const base = (over: Partial<MatchCampaign>): MatchCampaign => ({
  id: crypto.randomUUID(), title: "집밥 레시피", product: "간편 소스", category: "푸드", format: "튜토리얼", budget: 1_000_000,
  goal: "간단한 요리 레시피를 소개합니다", audience: "자취 요리에 관심 있는 시청자", brand: "오뚜기", deadline: "2030-01-01T00:00:00Z", ...over,
});
const channel = { title: "자취 요리 연구소", description: "자취생을 위한 간단한 레시피", subscribers: 50_000, topics: ["음식"] as const };

describe("campaign matching", () => {
  it("prefers the same field, shared words and a budget that fits the channel size", () => {
    const food = scoreCampaign(channel, base({}));
    const game = scoreCampaign(channel, base({ category: "게임", title: "신작 공략", product: "모바일 게임", goal: "초반 공략", audience: "게임 이용자" }));
    expect(food.score).toBeGreaterThan(game.score);
    expect(food.reasons.join(" ")).toContain("분야");
    expect(food.parts.budget).toBe(1);
  });
  it("drops weak or closed campaigns and sorts the rest", () => {
    const list = [
      base({ title: "A 푸드" }),
      base({ category: "여행", title: "해외 항공권", product: "항공권", goal: "여행", audience: "여행객" }),
      base({ title: "마감됨", deadline: "2020-01-01T00:00:00Z" }),
    ];
    const ranked = rankCampaigns(channel, list, 12, Date.parse("2026-12-03"));
    expect(ranked).toHaveLength(1);
    expect(ranked[0].id).toBe(list[0].id);
    expect(ranked.every((m) => m.score >= 25)).toBe(true);
  });
  it("limits the result count and writes a pitch under the server limit", () => {
    const many = Array.from({ length: 30 }, () => base({}));
    expect(rankCampaigns(channel, many, 5)).toHaveLength(5);
    expect(draftPitch("채널", { brand: "오뚜기", title: "집밥", product: "소스" }).length).toBeLessThanOrEqual(2000);
  });
});

import { aiSource, AI_CANDIDATES } from "@/lib/campaign-match";
describe("aiSource", () => {
  it("bounds and sanitizes what the model receives", () => {
    const c = { id: "1", title: "t".repeat(90) + " https://x.com", product: "p", category: "뷰티", format: "쇼츠", budget: 1_234_567, goal: "g", audience: "a", brand: "b", deadline: null };
    const src = aiSource({ title: "채널 <b>", topics: ["뷰티"], subscribers: 1000, description: "mail a@b.com 소개" } as never, Array(10).fill(c));
    expect(src.items).toHaveLength(AI_CANDIDATES);
    expect(src.items[0].t.length).toBeLessThanOrEqual(40);
    expect(src.items[0].b).toBe(123);
    expect(JSON.stringify(src)).not.toMatch(/https?:|@b\.com|<b>/);
  });
});

import { rankBrands, rankCollabs } from "@/lib/campaign-match";
describe("collab and brand ranking", () => {
  const channel = { title: "맛집 탐방", description: "서울 맛집 리뷰", subscribers: 5000, topics: ["음식"] as never };
  it("puts same-field collabs and brands first", () => {
    const c = rankCollabs(channel, [
      { id: "a", title: "게임 합방", description: "게임", categories: ["게임"] },
      { id: "b", title: "맛집 투어 콜라보", description: "서울 맛집", categories: ["푸드"] },
    ]);
    expect(c[0].id).toBe("b");
    expect(c.find((m) => m.id === "a")).toBeUndefined();
    const b = rankBrands(channel, [
      { id: "x", industry: "IT·테크", introduction: "기기", products: [], campaignCount: 3 },
      { id: "y", industry: "푸드", introduction: "맛집 간편식", products: ["도시락"], campaignCount: 1 },
    ]);
    expect(b[0].id).toBe("y");
  });
});
