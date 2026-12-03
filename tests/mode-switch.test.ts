import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), rpc: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/supabase", () => ({
  configured: () => true,
  currentUser: mocks.user,
  supabase: async () => ({ rpc: mocks.rpc, auth: {} }),
}));
vi.mock("@/lib/request-budget", () => ({ reserveRequestBudget: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));

import { switchMode } from "../src/app/actions";

const form = (mode?: string) => {
  const f = new FormData();
  if (mode !== undefined) f.set("mode", mode);
  return f;
};

describe("one account, two modes", () => {
  beforeEach(() => {
    mocks.user.mockReset();
    mocks.rpc.mockReset();
    mocks.revalidate.mockReset();
  });

  it("refreshes the layout (header shows the active mode) only after a successful switch", async () => {
    mocks.user.mockResolvedValue({ id: "u1" });
    mocks.rpc.mockResolvedValue({ data: "creator", error: null });
    await expect(switchMode(form("creator"))).rejects.toThrow("REDIRECT:/dashboard");
    expect(mocks.revalidate).toHaveBeenCalledExactlyOnceWith("/", "layout");
    mocks.revalidate.mockReset();
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "mode_not_switchable" } });
    await expect(switchMode(form("creator"))).rejects.toThrow("REDIRECT:/dashboard?mode=error");
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("sends signed-out visitors to login without touching the database", async () => {
    mocks.user.mockResolvedValue(null);
    await expect(switchMode(form("creator"))).rejects.toThrow("REDIRECT:/login?next=%2Fdashboard");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each(["admin", "", "BRAND", "creator; drop table profiles"])("ignores unsupported mode %j", async (mode) => {
    mocks.user.mockResolvedValue({ id: "u1" });
    await expect(switchMode(form(mode))).rejects.toThrow("REDIRECT:/dashboard");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("ignores a missing mode field", async () => {
    mocks.user.mockResolvedValue({ id: "u1" });
    await expect(switchMode(form())).rejects.toThrow("REDIRECT:/dashboard");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each(["brand", "creator"])("switches to %s through the database function and lands on the workspace", async (mode) => {
    mocks.user.mockResolvedValue({ id: "u1" });
    mocks.rpc.mockResolvedValue({ data: mode, error: null });
    await expect(switchMode(form(mode))).rejects.toThrow("REDIRECT:/dashboard");
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("switch_my_mode", { p_mode: mode });
  });

  it("returns to an allow-listed screen after switching, never to an arbitrary path", async () => {
    mocks.user.mockResolvedValue({ id: "u1" });
    mocks.rpc.mockResolvedValue({ data: "brand", error: null });
    const withNext = (next: string) => {
      const f = form("brand");
      f.set("next", next);
      return f;
    };
    await expect(switchMode(withNext("/campaigns/new"))).rejects.toThrow("REDIRECT:/campaigns/new");
    await expect(switchMode(withNext("/brand/products"))).rejects.toThrow("REDIRECT:/brand/products");
    for (const bad of ["https://evil.example/x", "//evil.example", "/admin/../x", "/unknown"])
      await expect(switchMode(withNext(bad))).rejects.toThrow("REDIRECT:/dashboard");
  });

  it("reports a rejected switch (e.g. staff accounts) instead of pretending it worked", async () => {
    mocks.user.mockResolvedValue({ id: "u1" });
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "mode_not_switchable" } });
    await expect(switchMode(form("creator"))).rejects.toThrow("REDIRECT:/dashboard?mode=error");
  });
});
