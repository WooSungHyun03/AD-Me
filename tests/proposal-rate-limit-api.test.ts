import { expect, it, vi } from "vitest";
import { POST } from "@/app/api/proposals/route";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  requireContext: async () => ({
    role: "creator",
    user: { id: "creator" },
    db: { rpc },
  }),
}));

it("reports the contact quota as a retryable 429 without leaking database details", async () => {
  rpc.mockResolvedValue({
    data: null,
    error: { code: "P0001", message: "rate_limited" },
  });
  const response = await POST(
    new Request("https://example.test/api/proposals", {
      method: "POST",
      body: JSON.stringify({
        campaignId: "ad000000-0000-4000-8000-000000000301",
        creatorId: "user-creator",
        kind: "application",
        brief: "가상 제품 리뷰 지원입니다.",
      }),
    }),
  );
  expect(response.status).toBe(429);
  const body = await response.json();
  expect(body.error.code).toBe("RATE_LIMITED");
  expect(body.error.message).toContain("잠시 후 다시 시도");
  expect(JSON.stringify(body)).not.toContain("P0001");
});
