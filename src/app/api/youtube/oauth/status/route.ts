import { NextResponse } from "next/server";
import { googleConfigured, googleRedirectUri } from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

// Public setup check: whether Google ownership verification is configured, and the exact redirect URI to register.
export function GET(request: Request) {
  return NextResponse.json(
    { configured: googleConfigured(), redirectUri: googleRedirectUri(request.url) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
