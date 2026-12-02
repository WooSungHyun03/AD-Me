import { beforeEach, expect, it, vi } from "vitest";
import { DELETE } from "@/app/api/campaigns/route";

const state = vi.hoisted(() => ({
  role: "brand",
  campaign: { id: "x", owner_id: "owner" } as null | { id: string; owner_id: string },
  proposals: 0,
  rpc: { error: null } as { error: null | { code: string; message: string } },
  del: { data: [{ id: "x" }], error: null } as {
    data: { id: string }[] | null;
    error: null | { code: string; message: string };
  },
  deleteCalled: 0,
  rpcCalled: 0,
}));
const revalidate = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath: revalidate }));
vi.mock("@/lib/api", async (original) => {
  const api = await original<typeof import("@/lib/api")>();
  return {
    ...api,
    requireContext: async () => ({
      role: state.role,
      user: { id: "owner" },
      db: {
        rpc: async () => {
          state.rpcCalled++;
          return state.rpc;
        },
        from: (table: string) => {
          if (table === "proposals")
            return {
              select: () => ({
                eq: async () => ({ count: state.proposals, error: null }),
              }),
            };
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: state.campaign, error: null }),
              }),
            }),
            delete: () => {
              state.deleteCalled++;
              return {
                eq: () => ({ eq: () => ({ select: async () => state.del }) }),
              };
            },
          };
        },
      },
    }),
  };
});
const id = "ad000000-0000-4000-8000-000000000301";
const call = (query = "?id=" + id, headers: HeadersInit = {}) =>
  DELETE(
    new Request("https://example.test/api/campaigns" + query, {
      method: "DELETE",
      headers,
    }),
  );
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(state, {
    role: "brand",
    campaign: { id, owner_id: "owner" },
    proposals: 0,
    rpc: { error: null },
    del: { data: [{ id }], error: null },
    deleteCalled: 0,
    rpcCalled: 0,
  });
});

it("deletes through the owner RPC and revalidates the workspace and board", async () => {
  const res = await call();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true, deleted: true });
  expect(state.rpcCalled).toBe(1);
  expect(state.deleteCalled).toBe(0);
  expect(revalidate).toHaveBeenCalledWith("/dashboard/campaigns");
  expect(revalidate).toHaveBeenCalledWith("/jobs");
});

it("falls back to the RLS delete while the RPC is not installed", async () => {
  state.rpc = { error: { code: "PGRST202", message: "missing" } };
  expect((await call()).status).toBe(200);
  expect(state.deleteCalled).toBe(1);
});

it("explains a marketplace-locked campaign instead of failing silently", async () => {
  state.rpc = { error: { code: "PGRST202", message: "missing" } };
  state.del = { data: [], error: null };
  const res = await call();
  expect(res.status).toBe(409);
  expect((await res.json()).error.message).toContain("모집을 마감");
});

it("keeps campaigns that already have proposals or applications", async () => {
  state.proposals = 2;
  const res = await call();
  expect(res.status).toBe(409);
  expect(state.rpcCalled + state.deleteCalled).toBe(0);
  expect(revalidate).not.toHaveBeenCalled();
});

it("maps the RPC's proposal guard and foreign-key conflicts to a friendly 409", async () => {
  state.rpc = { error: { code: "P0001", message: "CAMPAIGN_HAS_PROPOSALS" } };
  expect((await call()).status).toBe(409);
  state.rpc = { error: { code: "PGRST202", message: "missing" } };
  state.del = { data: null, error: { code: "23503", message: "fk" } };
  expect((await call()).status).toBe(409);
});

it("rejects creators, other owners, missing campaigns and malformed ids", async () => {
  state.role = "creator";
  expect((await call()).status).toBe(403);
  state.role = "brand";
  state.campaign = { id, owner_id: "someone-else" };
  expect((await call()).status).toBe(404);
  state.campaign = null;
  expect((await call()).status).toBe(404);
  expect((await call("?id=not-a-uuid")).status).toBe(422);
  expect(state.rpcCalled + state.deleteCalled).toBe(0);
});

it("refuses cross-site requests before touching the database", async () => {
  const res = await call("?id=" + id, { "sec-fetch-site": "cross-site" });
  expect(res.status).toBe(403);
  expect(state.rpcCalled + state.deleteCalled).toBe(0);
});
