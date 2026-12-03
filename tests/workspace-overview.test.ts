import { describe, expect, it } from "vitest";
import {
  awaitingAction,
  completeness,
  groupPasses,
  matches,
  splitOrders,
  summarizeWork,
} from "@/lib/workspace-overview";

const p = (kind: string, status: string) => ({
  kind,
  status,
  brand_id: "b",
  creator_user_id: "c",
});

describe("workspace overview helpers", () => {
  it("routes the next action to the right side", () => {
    expect(awaitingAction(p("application", "pending"), "brand")).toBe("지원에 응답");
    expect(awaitingAction(p("application", "pending"), "creator")).toBeNull();
    expect(awaitingAction(p("proposal", "pending"), "creator")).toBe("제안에 응답");
    expect(awaitingAction(p("proposal", "submitted"), "brand")).toBe("결과물 검토");
    expect(awaitingAction(p("proposal", "accepted"), "creator")).toBe("결과물 제출");
    expect(awaitingAction(p("proposal", "revision_requested"), "creator")).toBe("수정본 제출");
    expect(awaitingAction(p("proposal", "completed"), "brand")).toBeNull();
  });
  it("summarizes without inventing numbers", () => {
    const rows = [
      p("application", "pending"),
      p("proposal", "pending"),
      p("proposal", "accepted"),
      p("proposal", "completed"),
    ];
    expect(summarizeWork(rows, "brand")).toMatchObject({
      needAction: 1,
      unanswered: 1,
      active: 1,
      completed: 1,
      invitations: 0,
    });
    expect(summarizeWork(rows, "creator")).toMatchObject({ invitations: 1, needAction: 2 });
    expect(summarizeWork([], "brand").needAction).toBe(0);
  });
  it("computes completeness", () => {
    expect(completeness([{ done: true }, { done: false }])).toEqual({
      done: 1,
      total: 2,
      percent: 50,
    });
    expect(completeness([]).percent).toBe(100);
  });
  it("groups identical passes and folds stale pending orders", () => {
    const g = groupPasses([
      { sku: "brand_pro", expires_at: "2026-12-30T00:00:00Z", credits: 0 },
      { sku: "brand_pro", expires_at: "2026-12-30T05:00:00Z", credits: 0 },
      { sku: "chat_pass", expires_at: "2026-12-31T00:00:00Z", credits: 3 },
    ]);
    expect(g).toHaveLength(2);
    expect(g[0].count).toBe(2);
    const now = Date.parse("2026-12-02T00:00:00Z");
    const s = splitOrders(
      [
        { status: "pending", created_at: "2026-12-01T01:00:00Z" },
        { status: "pending", created_at: "2026-11-20T00:00:00Z" },
        { status: "paid", created_at: "2026-11-01T00:00:00Z" },
      ],
      now,
    );
    expect(s.stale).toHaveLength(1);
    expect(s.main).toHaveLength(2);
  });
  it("matches text loosely", () => {
    expect(matches("여름 캠페인", " 여름")).toBe(true);
    expect(matches("abc", "")).toBe(true);
    expect(matches("abc", "x")).toBe(false);
  });
});
