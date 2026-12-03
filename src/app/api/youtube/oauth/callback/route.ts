import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { currentUser } from "@/lib/supabase";
import { googleRedirectUri } from "@/lib/google-oauth";

// Constant-time comparison for the CSRF state cookie.
const sameState = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const back = (request: Request, status: string) => NextResponse.redirect(new URL(`/settings/youtube?google=${status}`, request.url));

export async function GET(request: Request) {
  const url = new URL(request.url), jar = await cookies();
  const state = url.searchParams.get("state"), code = url.searchParams.get("code");
  const expected = jar.get("yt_oauth_state")?.value, verifier = jar.get("yt_oauth_verifier")?.value;
  const clear = (r: NextResponse) => {
    for (const name of ["yt_oauth_state", "yt_oauth_verifier"])
      r.cookies.set(name, "", { path: "/api/youtube/oauth", maxAge: 0 });
    return r;
  };
  if (!state || !expected || !sameState(state, expected) || !verifier || !code || url.searchParams.has("error")) return clear(back(request, "failed"));
  const user = await currentUser();
  if (!user) return clear(NextResponse.redirect(new URL("/login?next=/settings/youtube", request.url)));
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID, clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) return clear(back(request, "unavailable"));
  const redirectUri = googleRedirectUri(request.url);
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!tokenResponse.ok) return clear(back(request, "failed"));
    const token = await tokenResponse.json() as { access_token?: string };
    if (!token.access_token) return clear(back(request, "failed"));
    const channelResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true", {
      headers: { authorization: `Bearer ${token.access_token}` }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    const channels = await channelResponse.json() as { items?: { id: string }[] };
    // Do not retain the OAuth credential beyond this ownership check.
    token.access_token = undefined;
    const channelIds = channels.items?.map((item) => item.id).filter(Boolean) ?? [];
    if (!channelResponse.ok || !channelIds.length) return clear(back(request, "mismatch"));
    const databaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!databaseUrl || !serviceKey) return clear(back(request, "unavailable"));
    const db = createClient(databaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    for (const channelId of channelIds) {
      const { data, error } = await db.rpc("oauth_verify_youtube_channel", { p_owner: user.id, p_channel_id: channelId });
      if (!error && data === true) return clear(back(request, "verified"));
    }
    return clear(back(request, "mismatch"));
  } catch {
    return clear(back(request, "failed"));
  }
}
