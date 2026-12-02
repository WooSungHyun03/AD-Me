import { describe, expect, it } from "vitest";
import {
  applyRecommendationAiOrder,
  validateRecommendationAiResult,
} from "@/lib/brand-recommendation-ai";

const ids = ["creator-one", "UC" + "a".repeat(22)];
const valid = {
  items: [
    {
      id: ids[1],
      reason: "음식 주제가 일치해 공개 채널 관점으로 살펴볼 만해요",
    },
    { id: ids[0], reason: "푸드 분야와 제품 리뷰 형식이 요청 조건과 맞아요" },
  ],
  model: "qwen3:14b-q4_K_M",
  promptVersion: "brand-recommendation-v1",
  runtimeVersion: "ollama-qwen3-14b-gpu-v3",
  sourceVersion: "a".repeat(64),
  usage: { inputTokens: 100, outputTokens: 50, durationNs: 1000 },
};

describe("brand recommendation AI boundary", () => {
  it("accepts only a complete ordering of the rule-generated candidate set", () => {
    const result = validateRecommendationAiResult(valid, ids);
    expect(result?.items.map((item) => item.id)).toEqual([ids[1], ids[0]]);
    expect(
      validateRecommendationAiResult(
        {
          ...valid,
          items: [
            ...valid.items,
            { id: "new", reason: "새 후보를 추가하는 추천 문구입니다" },
          ],
        },
        ids,
      ),
    ).toBeNull();
    expect(
      validateRecommendationAiResult(
        {
          ...valid,
          items: [valid.items[0], { ...valid.items[1], id: "invented" }],
        },
        ids,
      ),
    ).toBeNull();
  });

  it("never falls back to rule order when AI is unavailable or its output fails validation", () => {
    const rule = [
      { id: ids[0], score: 91 },
      { id: ids[1], score: 72 },
    ];
    expect(applyRecommendationAiOrder(rule, null)).toBeNull();
    const invalid = validateRecommendationAiResult(
      {
        ...valid,
        items: [
          {
            ...valid.items[0],
            reason: "음식 주제로 조회수 100만을 기대해볼 수 있어요",
          },
          valid.items[1],
        ],
      },
      ids,
    );
    expect(invalid).toBeNull();
    expect(applyRecommendationAiOrder(rule, invalid)).toBeNull();
  });

  it("attaches reasons without changing the candidate set", () => {
    const rule = [
      { id: ids[0], score: 91 },
      { id: ids[1], score: 72 },
    ];
    const result = validateRecommendationAiResult(valid, ids);
    const ranked = applyRecommendationAiOrder(rule, result);
    expect(ranked!.map((item) => item.id)).toEqual([ids[1], ids[0]]);
    expect(ranked!.every((item) => ids.includes(item.id))).toBe(true);
    expect(ranked![0].aiReason).toContain("음식");
  });
});
