import { describe, expect, it } from "vitest";
import { draftSource, templateDraft } from "@/lib/message-draft";

describe("message draft source", () => {
  it("strips links, e-mails and markup and bounds every field", () => {
    const s = draftSource({ who: "creator", name: "내 채널 <b>", about: "문의 a@b.co 또는 https://x.y/z " + "가".repeat(600), topics: ["뷰티", "a", "b", "c", "d", "e", "f"], subs: 1234.6, goal: "광고사", extra: "" });
    expect(s.name).toBe("내 채널 b");
    expect(s.about).not.toMatch(/@|https?:/);
    expect(s.about.length).toBeLessThanOrEqual(400);
    expect(s.topics).toHaveLength(6);
    expect(s.subs).toBe(1235);
    expect(Object.keys(s).sort()).toEqual(["about", "extra", "goal", "name", "subs", "topics", "who"]);
  });
  it("falls back to defaults for empty names", () => {
    expect(draftSource({ who: "brand", name: "", about: "", topics: [], subs: null, goal: "", extra: "" })).toMatchObject({ name: "상품", goal: "상대", subs: null });
  });
  it("template keeps the recipient placeholder and never adds links", () => {
    for (const who of ["creator", "brand"] as const) {
      const t = templateDraft({ who, name: "모던뷰티", about: "", topics: ["뷰티"], subs: null, goal: "x", extra: "스킨케어" });
      expect(t).toContain("{이름}");
      expect(t).not.toMatch(/https?:|@/);
    }
  });
});
