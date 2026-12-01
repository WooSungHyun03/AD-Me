import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase";

export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/settings/youtube", request.url));
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId || !process.env.GOOGLE_OAUTH_CLIENT_SECRET)
    return NextResponse.redirect(new URL("/settings/youtube?google=unavailable", request.url));
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const callback = new URL("/api/youtube/oauth/callback", request.url).toString();
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.search = new URLSearchParams({
    client_id: clientId, redirect_uri: callback, response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.readonly", state,
    code_challenge: challenge, code_challenge_method: "S256", access_type: "online",
  }).toString();
  const response = NextResponse.redirect(authorize);
  const secure = new URL(request.url).protocol === "https:";
  for (const [name, value] of [["yt_oauth_state", state], ["yt_oauth_verifier", verifier]] as const)
    response.cookies.set(name, value, { httpOnly: true, secure, sameSite: "lax", path: "/api/youtube/oauth", maxAge: 600 });
  return response;
}
