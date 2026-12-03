import { afterEach, expect, it, vi } from "vitest";
import { authCookieOptions } from "@/lib/auth-cookie";

afterEach(() => vi.unstubAllEnvs());

it("marks Supabase session cookies Secure and SameSite=Lax when the site is served over HTTPS", () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://be-celeb.org");
  expect(authCookieOptions()).toEqual({
    path: "/",
    sameSite: "lax",
    secure: true,
  });
});

it("keeps a local HTTP stack signed in by not forcing Secure there", () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
  expect(authCookieOptions().secure).toBe(false);
});
