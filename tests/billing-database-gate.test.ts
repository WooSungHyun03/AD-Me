import { afterEach, expect, it, vi } from "vitest";
import { POST as order } from "@/app/api/billing/orders/route";
import { POST as confirm } from "@/app/api/billing/confirm/route";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/private-activity", () => ({
  privateActivityAllowed: async () => true,
}));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  requireContext: async () => ({
    user: { id: "owner" },
    role: "brand",
    db: { rpc },
  }),
}));
afterEach(() => vi.unstubAllEnvs());
it("does not misreport a gate read failure as permission or invoke a payment provider", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "08006", message: "untrusted database detail" } });
  const response = await order(new Request("https://example.test/api/billing/orders", {method:"POST",body:"{}"}));
  expect(response.status).toBe(503);
  expect(JSON.stringify(await response.json())).not.toContain("untrusted database detail");
});
it.each([order, confirm])(
  "keeps confirmed private accounts behind the actual database billing gate",
  async (handler) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_fixture_only");
    rpc.mockResolvedValue({ data: false, error: null });
    const response = await handler(
      new Request("https://example.test/api/billing/test", {
        method: "POST",
        body: JSON.stringify({ sku: "search_run" }),
      }),
    );
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
    expect(rpc).toHaveBeenCalledWith("test_billing_available");
  },
);

