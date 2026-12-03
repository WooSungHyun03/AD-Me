import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/youtube/oauth/callback/route";

const h = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  user: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      h.jar.has(name) ? { name, value: h.jar.get(name)! } : undefined,
  }),
}));
vi.mock("@/lib/supabase", () => ({ currentUser: h.user }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc: h.rpc }),
}));

const callback = (query: string) =>
  new Request(`https://example.test/api/youtube/oauth/callback?${query}`);
const location = (response: Response) => response.headers.get("location") ?? "";

beforeEach(() => {
  vi.restoreAllMocks();
  h.jar.clear();
  h.user.mockReset().mockResolvedValue({ id: "user-1" });
  h.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  process.env.GOOGLE_OAUTH_CLIENT_ID = "fixture-client";
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = "fixture-secret";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://db.example.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-service";
  process.env.NEXT_PUBLIC_APP_URL = "https://example.test";
});

describe("YouTube OAuth callback", () => {
  it("rejects a state that differs from the cookie, including a different-length value, before any provider call", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch");
    h.jar.set("yt_oauth_state", "s".repeat(43));
    h.jar.set("yt_oauth_verifier", "v".repeat(64));
    for (const state of ["x".repeat(43), "s", "s".repeat(44)]) {
      const response = await GET(callback(`state=${state}&code=abc`));
      expect(location(response)).toContain("google=failed");
    }
    expect(fetcher).not.toHaveBeenCalled();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("calls Google with a timeout and without following redirects, and verifies only the signed-in owner", async () => {
    h.jar.set("yt_oauth_state", "s".repeat(43));
    h.jar.set("yt_oauth_verifier", "v".repeat(64));
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ access_token: "fixture-token" }))
      .mockResolvedValueOnce(
        Response.json({ items: [{ id: "UC" + "a".repeat(22) }] }),
      );
    const response = await GET(callback(`state=${"s".repeat(43)}&code=abc`));
    expect(location(response)).toContain("google=verified");
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [, init] of fetcher.mock.calls) {
      expect(init?.redirect).toBe("error");
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
    expect(h.rpc).toHaveBeenCalledWith("oauth_verify_youtube_channel", {
      p_owner: "user-1",
      p_channel_id: "UC" + "a".repeat(22),
    });
  });

  it("sends signed-out visitors to login without exchanging the code", async () => {
    h.user.mockResolvedValue(null);
    const fetcher = vi.spyOn(globalThis, "fetch");
    h.jar.set("yt_oauth_state", "s".repeat(43));
    h.jar.set("yt_oauth_verifier", "v".repeat(64));
    const response = await GET(callback(`state=${"s".repeat(43)}&code=abc`));
    expect(location(response)).toContain("/login?next=/settings/youtube");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
