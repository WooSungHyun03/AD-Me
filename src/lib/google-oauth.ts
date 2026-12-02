import { authSiteOrigin } from "./auth-links";

export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
export const googleConfigured = () =>
  Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY);

// Must match the authorized redirect URI registered in Google Cloud exactly.
export function googleRedirectUri(requestUrl: string) {
  try {
    return new URL("/api/youtube/oauth/callback", authSiteOrigin()).toString();
  } catch {
    return new URL("/api/youtube/oauth/callback", requestUrl).toString();
  }
}
