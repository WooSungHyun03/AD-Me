import { beforeEach, describe, expect, it, vi } from "vitest";

const currentUser = vi.fn();
vi.mock("@/lib/supabase", () => ({ currentUser }));
const { GET: start } = await import("@/app/api/youtube/oauth/start/route");
const { GET: status } = await import("@/app/api/youtube/oauth/status/route");

describe("Google ownership start and setup status", () => {
  beforeEach(() => {
    currentUser.mockResolvedValue({ id: "user-fixture" });
    process.env.NEXT_PUBLIC_APP_URL = "https://be-celeb.org";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-fixture";
    delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  });
  it("reports not configured and sends users back without calling Google", async () => {
    const info = await (await status(new Request("https://preview.example/api/youtube/oauth/status"))).json();
    expect(info).toEqual({ configured: false, redirectUri: "https://be-celeb.org/api/youtube/oauth/callback" });
    const response = await start(new Request("https://be-celeb.org/api/youtube/oauth/start"));
    expect(response.headers.get("location")).toContain("google=unavailable");
  });
  it("uses the registered redirect URI, PKCE, state and the read-only scope once configured", async () => {
    process.env.GOOGLE_OAUTH_CLIENT_ID = "client-id-fixture";
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = "server-secret-fixture";
    const response = await start(new Request("https://preview.example/api/youtube/oauth/start"));
    const target = new URL(response.headers.get("location")!);
    expect(target.origin + target.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(target.searchParams.get("redirect_uri")).toBe("https://be-celeb.org/api/youtube/oauth/callback");
    expect(target.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/youtube.readonly");
    expect(target.searchParams.get("code_challenge_method")).toBe("S256");
    expect(target.searchParams.get("state")).toBeTruthy();
    expect(response.headers.get("set-cookie")).toContain("yt_oauth_state");
    expect((await (await status(new Request("https://x/api/youtube/oauth/status"))).json()).configured).toBe(true);
  });
});
