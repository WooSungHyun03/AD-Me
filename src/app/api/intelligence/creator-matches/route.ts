import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";
import { LookupError, lookupChannel, parseChannelRef } from "@/lib/youtube-channel-lookup";
import { brandDirectoryPage } from "@/lib/marketplace-directory";
import { rankBrands, rankCollabs } from "@/lib/campaign-match";

/** "나와 잘 맞는 협업공고 / 광고주": free, rule-based ranking from the channel's public facts. */
export const POST = apiRoute("intelligence.creatorMatches.post", async (request) => {
  const context = await requireContext();
  if (context.role !== "creator") return fail("인플루언서 계정에서 사용할 수 있습니다", 403);
  const body = await parseBody(request, z.strictObject({ url: z.string().trim().min(3).max(240) }), "YouTube 채널 주소를 확인해주세요");
  const ref = parseChannelRef(body.url);
  if (!ref) return fail("youtube.com/@채널명 또는 youtube.com/channel/… 형태의 주소를 입력해주세요", 422);
  let channel;
  try {
    channel = await lookupChannel(ref);
  } catch (error) {
    if (error instanceof LookupError) return fail(error.message, error.kind === "not_found" ? 404 : error.kind === "quota" ? 429 : 503);
    throw error;
  }

  const today = new Date().toISOString().slice(0, 10);
  const collabRows = await context.db
    .from("creator_collabs")
    .select("id,title,description,categories,format,recruit_until")
    .eq("status", "open")
    .gte("recruit_until", today)
    .order("created_at", { ascending: false })
    .limit(150);
  if (collabRows.error) failDatabase(collabRows.error, "협업공고를 불러오지 못했습니다");
  const collabs = (collabRows.data ?? []).map((c) => ({
    id: String(c.id), title: String(c.title), description: String(c.description ?? ""),
    categories: Array.isArray(c.categories) ? c.categories.filter((x): x is string => typeof x === "string") : [],
    format: String(c.format ?? ""), recruitUntil: String(c.recruit_until ?? ""),
  }));

  const brands: z.infer<typeof brandDirectoryPage>["items"] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 4; page++) {
    const { data, error } = await context.db.rpc("brand_directory_page", { p_filters: { query: "", industry: "", sort: "latest", id: "" }, p_cursor: cursor, p_limit: 50 });
    if (error) failDatabase(error, "광고주 목록을 불러오지 못했습니다");
    const parsed = brandDirectoryPage.safeParse(data);
    if (!parsed.success) fail("광고주 목록을 확인할 수 없습니다", 503);
    brands.push(...parsed.data.items);
    cursor = parsed.data.nextCursor;
    if (!cursor) break;
  }

  const byCollab = new Map(collabs.map((c) => [c.id, c]));
  const byBrand = new Map(brands.map((b) => [b.id, b]));
  return NextResponse.json(
    {
      channel: { title: channel.title, avatar: channel.avatar, subscribers: channel.subscribers, topics: channel.topics },
      collabs: rankCollabs(channel, collabs).map((m) => ({ ...m, item: byCollab.get(m.id)! })),
      brands: rankBrands(channel, brands).map((m) => {
        const b = byBrand.get(m.id)!;
        return { ...m, item: { id: b.id, name: b.brandName, industry: b.industry, introduction: b.introduction, campaignCount: b.campaignCount } };
      }),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
