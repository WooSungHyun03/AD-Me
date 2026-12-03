import { describe, expect, it } from "vitest";
import { scoreCreatorAffinity } from "@/lib/creator-affinity";

describe("creator affinity", () => {
  it("scores shared and complementary tags and returns a deterministic idea", () => {
    const fit = scoreCreatorAffinity(
      {
        categories: ["뷰티"],
        vibes: ["차분한"],
        formats: ["브이로그"],
        followers: 10000,
      },
      {
        categories: ["뷰티", "패션"],
        vibes: ["차분한"],
        formats: ["브이로그"],
        followers: 12000,
      },
    );
    expect(fit.score).toBeGreaterThan(80);
    expect(fit.coverage).toBe(100);
    expect(fit.reasons).toContain("함께 다루는 분야: 뷰티");
    expect(fit.idea).toContain("브이로그");
  });

  it("reduces coverage when data is missing instead of inventing values", () => {
    const fit = scoreCreatorAffinity(
      { categories: ["뷰티"], vibes: [], formats: [] },
      { categories: ["뷰티"], vibes: [], formats: [], followers: null },
    );
    expect(fit.score).toBe(100);
    expect(fit.coverage).toBe(35);
    expect(fit.reasons).toContain("분위기 정보가 부족해요");
  });
});
