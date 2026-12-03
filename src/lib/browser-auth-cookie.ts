// Browser-side twin of auth-cookie.ts: keeps a refreshed session cookie `Secure` on HTTPS pages.
export const browserCookieOptions = () => ({
  path: "/",
  sameSite: "lax" as const,
  secure: typeof location !== "undefined" && location.protocol === "https:",
});
