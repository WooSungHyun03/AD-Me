import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, parseInput, requireContext } from "@/lib/api";
import { LookupError, lookupChannel, parseChannelRef } from "@/lib/youtube-channel-lookup";
import { jobAccepting, jobDeadline, jobsSchema } from "@/app/jobs/model";
import { applyConditions, campaignFits, matchConditionsSchema, noConditions, relaxationNote } from "@/lib/match-conditions";
import { AI_CANDIDATES, aiSource, rankCampaigns, type MatchCampaign } from "@/lib/campaign-match";

const PAGES = 4;

/**
 * Finds open campaigns that suit one YouTube channel in two steps. Rules rank every open campaign at once and the
 * answer comes back immediately; the best few are also queued for the local language model, which re-ranks them and
 * explains each choice (poll with GET). One matching counts as one use of "AI 캠페인 매칭" (3 free, then the pass).
 */
export const POST = apiRoute("intelligence.campaignMatch.post", async (request) => {
  const context = await requireContext();
  if (context.role !== "creator" && context.role !== "brand") return fail("로그인한 광고주 또는 인플루언서 계정에서 사용할 수 있습니다", 403);
  const body = await parseBody(request, z.strictObject({ url: z.string().trim().min(3).max(240), conditions: matchConditionsSchema.optional() }), "YouTube 채널 주소를 확인해주세요");
  const ref = parseChannelRef(body.url);
  if (!ref) return fail("youtube.com/@채널명 또는 youtube.com/channel/… 형태의 주소를 입력해주세요", 422);
  let channel;
  try {
    channel = await lookupChannel(ref);
  } catch (error) {
    if (error instanceof LookupError) return fail(error.message, error.kind === "not_found" ? 404 : error.kind === "quota" ? 429 : 503);
    throw error;
  }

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
  // The creator's conditions are a hard filter: the rules and the model only see campaigns that satisfy them.
  const conditions = body.conditions ?? noConditions;
  const fitted = applyConditions(campaigns, conditions, campaignFits);
  const matches = rankCampaigns(channel, fitted.items, 12);
  const byId = new Map(campaigns.map((c) => [c.id, c]));

  // Queue the model step; the run is counted here, after the channel and the campaigns were found.
  let runId: string | null = null;
  let ai: "queued" | "unavailable" = "unavailable";
  const candidates = matches.slice(0, AI_CANDIDATES).map((m) => byId.get(m.id)!);
  if (candidates.length) {
    const created = await context.db.rpc("campaign_match_create", { p_source: aiSource(channel, candidates) });
    if (!created.error && typeof created.data === "string") {
      runId = z.uuid().parse(created.data);
      ai = "queued";
    } else if (created.error?.message === "AI_ENTITLEMENT_REQUIRED") {
      return fail("무료 매칭 3회를 모두 사용했습니다. AI 캠페인 매칭권을 구매해주세요", 402);
    } else {
      return fail("AI 분석을 시작하지 못했습니다. 잠시 후 다시 시도해주세요", 503);
    }
  }
  return NextResponse.json(
    {
      channel: { title: channel.title, avatar: channel.avatar, subscribers: channel.subscribers, topics: channel.topics, url: channel.url },
      scanned: campaigns.length,
      fitted: fitted.items.length,
      relaxedNote: relaxationNote(fitted.relaxed, conditions),
      ai,
      runId,
      aiOrder: candidates.map((c) => c.id),
      matches: matches.map((m) => ({ ...m, campaign: byId.get(m.id)! })),
    },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );
});

const outputSchema = z.strictObject({
  matches: z.array(z.strictObject({ n: z.number().int().min(1).max(8), score: z.number().int().min(0).max(100), reason: z.string().min(10).max(200) })).min(1).max(8),
  model: z.enum(["qwen3:1.7b-q4_K_M", "qwen3:14b-q4_K_M"]),
  promptVersion: z.literal("campaign-match-v1"),
  runtimeVersion: z.enum(["ollama-qwen3-local-v2", "ollama-qwen3-14b-gpu-v3"]),
  sourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
  usage: z.strictObject({ inputTokens: z.number().int(), outputTokens: z.number().int(), durationNs: z.number().int() }),
});

export const GET = apiRoute("intelligence.campaignMatch.get", async (request) => {
  const context = await requireContext();
  if (context.role !== "creator" && context.role !== "brand") return fail("로그인한 광고주 또는 인플루언서 계정에서 사용할 수 있습니다", 403);
  const id = parseInput(z.uuid(), new URL(request.url).searchParams.get("id"), "요청 번호를 확인해주세요");
  const { data, error } = await context.db.rpc("campaign_match_get", { p_id: id });
  if (error) failDatabase(error, "AI 분석 상태를 불러오지 못했습니다");
  const parsed = z
    .strictObject({ id: z.uuid(), status: z.enum(["queued", "running", "done", "failed"]), output: outputSchema.nullable() })
    .safeParse(data);
  if (!parsed.success) fail("AI 분석 응답을 확인할 수 없습니다", 503);
  return NextResponse.json(parsed.data, { headers: { "Cache-Control": "private, no-store" } });
});
