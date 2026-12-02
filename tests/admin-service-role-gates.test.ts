import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as retention } from "@/app/api/admin/retention/route";
import { POST as outbox } from "@/app/api/admin/email-outbox/route";
import { POST as uploads } from "@/app/api/admin/uploads/route";
import { POST as restrict } from "@/app/api/admin/restrict/route";

const h = vi.hoisted(() => ({
  role: "admin",
  provisioned: true,
  claims: vi.fn(),
  svc: vi.fn(),
  rpc: vi.fn(),
}));
const userId = "00000000-0000-4000-8000-000000000016";
vi.mock("@/lib/supabase", () => ({
  configured: () => true,
  supabase: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: userId } }, error: null }),
      getClaims: h.claims,
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { role: h.role, name: "fixture" },
            error: null,
          }),
        }),
      }),
    }),
    rpc: async (name: string) =>
      name === "is_admin_provisioned"
        ? { data: h.provisioned, error: null }
        : h.rpc(name),
  }),
}));
vi.mock("@/lib/uploads", async (original) => ({
  ...(await original<typeof import("@/lib/uploads")>()),
  storageAdmin: h.svc,
}));
const post = (path: string, body: unknown = { action: "run" }) =>
  new Request(`https://example.test/api/admin/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const fresh = () => ({
  sub: userId,
  aal: "aal2",
  amr: [{ method: "mfa/totp", timestamp: Math.floor(Date.now() / 1000) }],
});
const routes = [
  ["retention", retention, { action: "run" }],
  ["email-outbox", outbox, {}],
  ["uploads", uploads, {}],
  [
    "restrict",
    restrict,
    { action: "lift", restrictionId: "00000000-0000-4000-8000-000000000001" },
  ],
] as const;

beforeEach(() => {
  vi.resetAllMocks();
  h.role = "admin";
  h.provisioned = true;
  h.claims.mockResolvedValue({ data: { claims: fresh() }, error: null });
  h.rpc.mockResolvedValue({ data: true, error: null });
  h.svc.mockReturnValue({ rpc: vi.fn(), storage: {}, from: vi.fn() });
});

describe("service-role admin routes need a provisioned admin with fresh OTP, not just the admin role", () => {
  for (const [name, handler, body] of routes) {
    it(`${name}: refuses an admin session without recent MFA before touching the service client`, async () => {
      h.claims.mockResolvedValue({
        data: { claims: { sub: userId, aal: "aal1", amr: [] } },
        error: null,
      });
      const response = await handler(post(name, body));
      expect(response.status).toBe(403);
      expect(h.svc).not.toHaveBeenCalled();
    });
    it(`${name}: refuses an admin whose invitation is not provisioned`, async () => {
      h.provisioned = false;
      const response = await handler(post(name, body));
      expect(response.status).toBe(403);
      expect(h.svc).not.toHaveBeenCalled();
    });
    it(`${name}: refuses non-admin roles`, async () => {
      h.role = "brand";
      const response = await handler(post(name, body));
      expect(response.status).toBe(403);
      expect(h.svc).not.toHaveBeenCalled();
    });
  }
});
