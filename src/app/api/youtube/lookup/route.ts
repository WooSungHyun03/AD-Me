import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, parseBody } from "@/lib/api";
import { LookupError, lookupChannel, parseChannelRef, type ChannelProfile } from "@/lib/youtube-channel-lookup";

// Best-effort protection for the shared YouTube quota: a per-client window and a short result cache.
const windowMs = 10 * 60_000;
const perClient = 8;
const hits = new Map<string, number[]>();
const cache = new Map<string, { at: number; profile: ChannelProfile }>();

function throttled(request: Request) {
  const client = (request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "anonymous").trim().slice(0, 64);
  const now = Date.now();
  const recent = (hits.get(client) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= perClient) return true;
  recent.push(now);
  hits.set(client, recent);
  if (hits.size > 2000) for (const [key, times] of hits) if (!times.some((t) => now - t < windowMs)) hits.delete(key);
  return false;
}

export const POST = apiRoute("youtube.lookup", async (request) => {
  const body = await parseBody(request, z.strictObject({ url: z.string().trim().min(3).max(240) }), "YouTube 채널 주소를 확인해주세요");
  const ref = parseChannelRef(body.url);
  if (!ref) fail("youtube.com/@채널명 또는 youtube.com/channel/… 형태의 주소를 입력해주세요", 422);
  const cacheKey = `${ref.kind}:${ref.value.toLowerCase()}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < 60 * 60_000) return NextResponse.json({ channel: hit.profile }, { headers: { "Cache-Control": "no-store" } });
  if (throttled(request)) fail("짧은 시간에 너무 많이 조회했어요. 잠시 후 다시 시도해주세요", 429);
  try {
    const profile = await lookupChannel(ref);
    cache.set(cacheKey, { at: Date.now(), profile });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return NextResponse.json({ channel: profile }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof LookupError) fail(error.message, error.kind === "not_found" ? 404 : error.kind === "quota" ? 429 : 503);
    throw error;
  }
});
