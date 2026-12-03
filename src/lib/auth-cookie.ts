import { getConfig } from "./config";

// Supabase's SSR default leaves `Secure` unset. When the site is served over HTTPS the session cookies must
// never travel over plain HTTP; a local HTTP stack keeps working because the flag follows the app origin.
export function authCookieOptions() {
  const origin = getConfig().appOrigin ?? "";
  return {
    path: "/",
    sameSite: "lax" as const,
    secure: origin.startsWith("https://"),
  };
}
