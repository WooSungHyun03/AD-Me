import { describe, expect, it } from "vitest";
import {
  aiRankedList,
  aiReviewPhase,
  allIdsKnown,
  creatorReviewPhase,
  splitCreatorList,
  unknownIds,
  validateCreatorAffinityOutput,
  type CreatorReview,
} from "@/lib/ai-review";
import {
  applyRecommendationAiOrder,
  validateRecommendationAiResult,
} from "@/lib/brand-recommendation-ai";

const ids = ["creator-a", "UC" + "b".repeat(22), "creator-c"];
const base = {
  model: "qwen3:14b-q4_K_M",
  promptVersion: "brand-recommendation-v1",
  runtimeVersion: "ollama-qwen3-14b-gpu-v3",
  sourceVersion: "a".repeat(64),
  usage: { inputTokens: 100, outputTokens: 50, durationNs: 1000 },
};
const ai = (order: string[]) => ({
  ...base,
  items: order.map((id) => ({
    id,
    reason: "음식 분야와 리뷰 형식이 요청 조건에 잘 어울리는 후보예요",
  })),
});

describe("candidate validation", () => {
  it("rejects ids that are not in the candidate set", () => {
    expect(unknownIds(["creator-a", "ghost"], ids)).toEqual(["ghost"]);
    expect(allIdsKnown(["creator-a", "ghost"], ids)).toBe(false);
    expect(allIdsKnown(["creator-a", "creator-a"], ids)).toBe(false);
    expect(allIdsKnown([ids[2], ids[0]], ids)).toBe(true);
  });

  it("rejects an AI result containing an invented or missing channel", () => {
    expect(validateRecommendationAiResult(ai([...ids, "invented"]), ids)).toBeNull();
    expect(validateRecommendationAiResult(ai([ids[0], "invented", ids[2]]), ids)).toBeNull();
    expect(validateRecommendationAiResult(ai([ids[0], ids[1]]), ids)).toBeNull();
    expect(validateRecommendationAiResult(ai([ids[2], ids[0], ids[1]]), ids)).not.toBeNull();
  });

  it("builds the shown list only from the AI result, in the AI's order", () => {
    const items = ids.map((id, index) => ({ id, ruleRank: index }));
    const result = validateRecommendationAiResult(ai([ids[2], ids[0], ids[1]]), ids);
    const ranked = applyRecommendationAiOrder(items, result);
    expect(ranked?.map((item) => item.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(ranked?.every((item) => item.aiReason.length >= 20)).toBe(true);
    expect(aiRankedList(items, (item) => item.id, null)).toBeNull();
    // A result naming a candidate the page does not have is refused outright.
    expect(
      aiRankedList(items.slice(0, 2), (item) => item.id, {
        items: [
          { id: ids[2], reason: "x".repeat(20) },
          { id: ids[0], reason: "y".repeat(20) },
        ],
      }),
    ).toBeNull();
  });
});

describe("result schema validation", () => {
  it("rejects reasons with numbers, claims, contact info or no Korean", () => {
    for (const reason of [
      "음식 분야에서 조회수 100만을 기대할 수 있는 후보예요",
      "음식 분야에서 매출 성장에 효과가 있는 후보예요 좋아요",
      "음식 분야이며 연락은 test@example.com 으로 하세요 좋아요",
      "this reason is long enough but has no hangul at all",
      "짧은 이유",
    ]) {
      const bad = ai(ids);
      bad.items[0] = { id: ids[0], reason };
      expect(validateRecommendationAiResult(bad, ids)).toBeNull();
    }
  });

  it("rejects unknown model/runtime pairs and extra keys", () => {
    expect(validateRecommendationAiResult({ ...ai(ids), model: "gpt-4" }, ids)).toBeNull();
    expect(
      validateRecommendationAiResult({ ...ai(ids), runtimeVersion: "ollama-qwen3-local-v2" }, ids),
    ).toBeNull();
    expect(validateRecommendationAiResult({ ...ai(ids), extra: 1 }, ids)).toBeNull();
  });

  it("validates the creator-mode review output", () => {
    const output = {
      idea: "뷰티 분야 브이로그 형식으로 서로의 시선을 이어 공개하는 협업 콘텐츠를 함께 만들어보세요",
      model: "qwen3:1.7b-q4_K_M",
      promptVersion: "creator-affinity-v1",
      runtimeVersion: "ollama-qwen3-local-v2",
      sourceVersion: "c".repeat(64),
      usage: { inputTokens: 10, outputTokens: 10, durationNs: 10 },
    };
    expect(validateCreatorAffinityOutput(output)?.idea).toContain("뷰티");
    expect(validateCreatorAffinityOutput({ ...output, idea: "짧음" })).toBeNull();
    expect(validateCreatorAffinityOutput({ ...output, model: "qwen3:14b-q4_K_M" })).toBeNull();
    expect(validateCreatorAffinityOutput(null)).toBeNull();
  });
});

describe("AI unavailable state", () => {
  const common = { candidateCount: 4, jobId: "job-1" };
  it("is ready only after a validated AI result", () => {
    expect(aiReviewPhase({ ...common, outcome: null })).toBe("pending");
    expect(aiReviewPhase({ ...common, outcome: "done" })).toBe("ready");
  });

  it("never reports ready for failure, invalid output, timeout or no job", () => {
    expect(aiReviewPhase({ ...common, outcome: "failed" })).toBe("failed");
    expect(aiReviewPhase({ ...common, outcome: "invalid" })).toBe("failed");
    expect(aiReviewPhase({ ...common, outcome: "timeout" })).toBe("waiting");
    expect(aiReviewPhase({ candidateCount: 4, jobId: "" })).toBe("unavailable");
    expect(aiReviewPhase({ ...common, unavailable: true, outcome: "done" })).toBe("unavailable");
  });

  it("distinguishes entitlement, login and role states", () => {
    expect(aiReviewPhase({ ...common, needsPass: true })).toBe("needs_pass");
    expect(aiReviewPhase({ ...common, signedOut: true })).toBe("signed_out");
    expect(aiReviewPhase({ ...common, wrongRole: true })).toBe("wrong_role");
    expect(aiReviewPhase({ candidateCount: 0, jobId: "job-1" })).toBe("empty");
  });

  it("creator mode shows only AI-reviewed candidates as recommended", () => {
    const pool = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const reviews: Record<string, CreatorReview> = {
      a: { state: "pending" },
      b: { state: "done", jobId: "j", idea: "아이디어" },
      c: { state: "failed" },
    };
    const { recommended, others } = splitCreatorList(pool, reviews);
    expect(recommended.map((item) => item.id)).toEqual(["b"]);
    expect(others.map((item) => item.id)).toEqual(["a", "c"]);
    expect(splitCreatorList(pool, {}).recommended).toEqual([]);
  });

  it("creator mode phase reflects pending, waiting, failed and ready", () => {
    const auto = ["a", "b"];
    expect(creatorReviewPhase(auto, {})).toBe("pending");
    expect(creatorReviewPhase(auto, { a: { state: "failed" }, b: { state: "failed" } })).toBe("failed");
    expect(
      creatorReviewPhase(auto, { a: { state: "waiting", jobId: "j" }, b: { state: "failed" } }),
    ).toBe("waiting");
    expect(
      creatorReviewPhase(auto, {
        a: { state: "done", jobId: "j", idea: "x" },
        b: { state: "pending" },
      }),
    ).toBe("ready");
    expect(
      creatorReviewPhase(auto, { a: { state: "needs_pass" }, b: { state: "needs_pass" } }),
    ).toBe("needs_pass");
    expect(creatorReviewPhase([], {})).toBe("empty");
  });
});
