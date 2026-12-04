import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";
import { LookupError, lookupChannel, parseChannelRef } from "@/lib/youtube-channel-lookup";
import { brandDirectoryPage } from "@/lib/marketplace-directory";
import { applyConditions, brandFits, collabFits, matchConditionsSchema, noConditions, relaxationNote, type Relaxation } from "@/lib/match-conditions";
import { aiSourceFor, rankBrands, rankCollabs } from "@/lib/campaign-match";

/** "나와 잘 맞는 협업공고 / 광고주": free, rule-based ranking from the channel's public facts. */
export const POST = apiRoute("intelligence.creatorMatches.post", async (request) => {
  const context = await requireContext();
  if (context.role !== "creator" && context.role !== "brand") return fail("로그인한 광고주 또는 인플루언서 계정에서 사용할 수 있습니다", 403);
  const body = await parseBody(request, z.strictObject({ url: z.string().trim().min(3).max(240), kind: z.enum(["collabs", "brands"]), conditions: matchConditionsSchema.optional() }), "YouTube 채널 주소를 확인해주세요");
  const ref = parseChannelRef(body.url);
  if (!ref) return fail("youtube.com/@채널명 또는 youtube.com/channel/… 형태의 주소를 입력해주세요", 422);
  let channel;
  try {
    channel = await lookupChannel(ref);
  } catch (error) {
    if (error instanceof LookupError) return fail(error.message, error.kind === "not_found" ? 404 : error.kind === "quota" ? 429 : 503);
    throw error;
  }

  const kind = body.kind;
  const conditions = body.conditions ?? noConditions;
  let relaxed: Relaxation = "none";
  const today = new Date().toISOString().slice(0, 10);
  // Retrieval only: the rules choose which 8 candidates the model reads; the shown ranking, scores and reasons are the model's.
  let candidates: { id: string; view: Record<string, unknown>; source: { title: string; detail: string; field: string; number: number; note: string } }[] = [];
  if (kind === "collabs") {
    const rows = await context.db
      .from("creator_collabs")
      .select("id,title,description,categories,format,recruit_until")
      .eq("status", "open")
      .gte("recruit_until", today)
      .order("created_at", { ascending: false })
      .limit(150);
    if (rows.error) failDatabase(rows.error, "협업공고를 불러오지 못했습니다");
    const list = (rows.data ?? []).map((c) => ({
      id: String(c.id), title: String(c.title), description: String(c.description ?? ""),
      categories: Array.isArray(c.categories) ? c.categories.filter((x): x is string => typeof x === "string") : [],
      format: String(c.format ?? ""), recruitUntil: String(c.recruit_until ?? ""),
    }));
    const by = new Map(list.map((c) => [c.id, c]));
    const fitted = applyConditions(list, conditions, collabFits);
    relaxed = fitted.relaxed;
    candidates = rankCollabs(channel, fitted.items, 8, true).map((m) => {
      const c = by.get(m.id)!;
      return { id: c.id, view: { id: c.id, title: c.title, categories: c.categories, format: c.format, recruitUntil: c.recruitUntil }, source: { title: c.title, detail: c.format || "영상", field: c.categories.join("·") || "기타", number: 0, note: c.description } };
    });
  } else {
    const brands: z.infer<typeof brandDirectoryPage>["items"] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 4; page++) {
      const load = () => context.db.rpc("brand_directory_page", { p_filters: { query: "", industry: "", sort: "latest", id: "" }, p_cursor: cursor, p_limit: 50 });
      let { data, error } = await load();
      // The directory is rate limited per minute: wait briefly and retry once before giving up.
      if (error) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        ({ data, error } = await load());
      }
      // Keep the brands already loaded instead of failing the whole run.
      if (error && brands.length > 0) break;
      if (error) return fail("광고주 목록이 잠시 혼잡해요. 1분 뒤에 다시 시도해주세요", 429);
      const parsed = brandDirectoryPage.safeParse(data);
      if (!parsed.success) fail("광고주 목록을 확인할 수 없습니다", 503);
      brands.push(...parsed.data.items);
      cursor = parsed.data.nextCursor;
      if (!cursor) break;
    }
    const by = new Map(brands.map((b) => [b.id, b]));
    const fitted = applyConditions(brands, conditions, (b, c) => brandFits({ industry: b.industry, campaignFits: true }, c));
    relaxed = fitted.relaxed;
    candidates = rankBrands(channel, fitted.items, 8, true).map((m) => {
      const b = by.get(m.id)!;
      return { id: b.id, view: { id: b.id, name: b.brandName, industry: b.industry, introduction: b.introduction, campaignCount: b.campaignCount }, source: { title: b.brandName, detail: b.products.join(", ") || "상품 정보 없음", field: b.industry, number: b.campaignCount, note: b.introduction } };
    });
  }
  if (!candidates.length) return NextResponse.json({ channel: { title: channel.title, avatar: channel.avatar, subscribers: channel.subscribers, topics: channel.topics }, runId: null, candidates: [] });

  const created = await context.db.rpc("campaign_match_create", { p_source: aiSourceFor(kind === "collabs" ? "협업공고" : "광고주", channel, candidates.map((c) => c.source)) });
  if (created.error?.message === "AI_ENTITLEMENT_REQUIRED") return fail("AI 맞춤 추천권이 필요합니다. 요금제에서 구매해주세요", 402);
  if (created.error || typeof created.data !== "string") return fail("AI 분석을 시작하지 못했습니다. 잠시 후 다시 시도해주세요", 503);
  return NextResponse.json(
    {
      channel: { title: channel.title, avatar: channel.avatar, subscribers: channel.subscribers, topics: channel.topics },
      runId: z.uuid().parse(created.data),
      relaxedNote: relaxationNote(relaxed, conditions),
      candidates: candidates.map((c) => c.view),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
