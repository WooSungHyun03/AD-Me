import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const rpc = vi.fn();
const currentUser = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined }),
}));
vi.mock("@/lib/supabase", () => ({ currentUser }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));
const { GET } = await import("@/app/api/youtube/oauth/callback/route");

describe("YouTube Google ownership callback", () => {
  beforeEach(() => {
    jar.clear(); rpc.mockReset();
    currentUser.mockResolvedValue({ id: "user-fixture" });
    process.env.GOOGLE_OAUTH_CLIENT_ID = "client-id-fixture";
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = "server-secret-fixture";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://database.example";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-fixture";
    jar.set("yt_oauth_state", "state-fixture");
    jar.set("yt_oauth_verifier", "pkce-verifier-fixture");
  });

  it("validates state, uses mocked Google endpoints and marks only a returned channel", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "ephemeral" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ id: "UC0123456789012345678901" }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request("https://be-celeb.org/api/youtube/oauth/callback?code=code-fixture&state=state-fixture"));
    expect(response.headers.get("location")).toContain("google=verified");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain("mine=true");
    expect(rpc).toHaveBeenCalledWith("oauth_verify_youtube_channel", { p_owner: "user-fixture", p_channel_id: "UC0123456789012345678901" });
    expect(String(fetchMock.mock.calls[0][1]?.body)).toContain("code_verifier=pkce-verifier-fixture");
    vi.unstubAllGlobals();
  });

  it("rejects a state mismatch without contacting Google", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request("https://be-celeb.org/api/youtube/oauth/callback?code=code-fixture&state=wrong"));
    expect(response.headers.get("location")).toContain("google=failed");
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
