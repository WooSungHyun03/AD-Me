import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";
import { LookupError, lookupChannel, parseChannelRef } from "@/lib/youtube-channel-lookup";
import { jobAccepting, jobDeadline, jobsSchema } from "@/app/jobs/model";
import { rankCampaigns, type MatchCampaign } from "@/lib/campaign-match";

const PAGES = 4;

/**
 * Finds open campaigns that suit one YouTube channel. The channel's public facts (name, description, topics,
 * subscriber count) are compared with every open campaign; nothing is stored. A matching counts as one use of
 * the "AI 캠페인 매칭" service (3 free uses, then the pass).
 */
export const POST = apiRoute("intelligence.campaignMatch.post", async (request) => {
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
  // The run is counted only after the channel was found.
  const gate = await context.db.rpc("creator_feature_authorize", { p_sku: "campaign_match" });
  if (gate.error?.message === "AI_ENTITLEMENT_REQUIRED") return fail("무료 매칭 3회를 모두 사용했습니다. AI 캠페인 매칭권을 구매해주세요", 402);
  if (gate.error) failDatabase(gate.error, "캠페인 매칭을 시작하지 못했습니다. 잠시 후 다시 시도해주세요");

  const campaigns: MatchCampaign[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < PAGES; page++) {
    const { data, error } = await context.db.rpc("campaign_directory_page", {
      p_filters: { open: true, sort: "deadline" },
      p_cursor: cursor,
      p_limit: 50,
    });
    if (error) failDatabase(error, "캠페인 목록을 불러오지 못했습니다");
    const listing = data as { items?: unknown; nextCursor?: string | null } | null;
    const rows = jobsSchema.safeParse(listing?.items ?? []);
    if (!rows.success) fail("캠페인 목록을 확인할 수 없습니다", 503);
    for (const row of rows.data) {
      if (row.owned || row.applied || !jobAccepting(row)) continue;
      campaigns.push({
        id: row.id,
        title: row.brief.title,
        product: row.brief.product,
        category: row.brief.category,
        format: row.brief.format,
        budget: row.brief.budget_krw,
        goal: row.brief.goal,
        audience: row.brief.target_audience,
        brand: row.brand_name ?? row.example_brand ?? "광고주",
        deadline: jobDeadline(row),
      });
    }
    cursor = listing?.nextCursor ?? null;
    if (!cursor) break;
  }
  const matches = rankCampaigns(channel, campaigns, 12);
  const byId = new Map(campaigns.map((c) => [c.id, c]));
  return NextResponse.json(
    {
      channel: { title: channel.title, avatar: channel.avatar, subscribers: channel.subscribers, topics: channel.topics, url: channel.url },
      scanned: campaigns.length,
      matches: matches.map((m) => ({ ...m, campaign: byId.get(m.id)! })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
