"use server";

import { z } from "zod";
import {
  rank,
  matchingPolicySchema,
  formats,
  vibes as knownVibes,
  type Policy,
} from "@/lib/catalog";
import { context } from "@/lib/api";
import { reserveRequestBudget } from "@/lib/request-budget";
import { confirmedProductConditionContext } from "@/lib/product-condition-workflow";
import { publicCreators } from "@/lib/data";
import type { FeaturedChannel } from "@/lib/featured-youtube";
import { readYoutubeDirectory } from "@/lib/youtube-directory";
import { configured, supabase } from "@/lib/supabase";
import { publicTopicOptions } from "@/lib/public-youtube-topics";
import { keywordsFrom, relevance, safeKeyword } from "@/lib/relevance";
import {
  capabilitySchema,
  prioritizeConnectable,
  type CollaborationCapability,
} from "@/lib/collaboration-capabilities";

const topic = z.custom<keyof typeof publicTopicOptions>(
  (value) =>
    typeof value === "string" && Object.hasOwn(publicTopicOptions, value),
);
const input = z.object({
  product: z.string().trim().min(2).max(120),
  audience: z.string().trim().min(2).max(160),
  category: topic,
  preference: z.string().trim().max(120),
  format: z.union([z.literal(""), z.enum(formats as [string, ...string[]])]),
  policy: matchingPolicySchema,
});
export type RecommendationState = {
  error?: string;
  brief?: {
    product: string;
    audience: string;
    category: string;
    policy: Policy;
    keywords?: string[];
    format?: string;
    confirmedSource?: {
      id: string;
      sourceVersion: string;
      promptVersion: string;
    };
  };
  registered?: Array<{
    id: string;
    name: string;
    score: number | null;
    reasons: string[];
    missing: string[];
    coverage: number;
    status: "eligible" | "hold";
    verified?: boolean;
    example?: boolean;
    contactAvailable?: boolean;
    keywordHits?: string[];
    aiReason?: string;
  }>;
  channels?: FeaturedChannel[];
  channelHits?: Record<string, string[]>;
  incomplete?: boolean;
  aiJobId?: string;
  aiUnavailable?: boolean;
  signedOut?: boolean;
  needsPass?: boolean;
  wrongRole?: boolean;
};

export async function recommendCreators(
  _previous: RecommendationState,
  form: FormData,
): Promise<RecommendationState> {
  const parsed = input.safeParse({
    product: form.get("product"),
    audience: form.get("audience"),
    category: form.get("category"),
    preference: form.get("preference"),
    format: form.get("format") ?? "",
    // No budget is asked for: category must match, everything else is a preference.
    policy: { category: "hard", budget: "soft", unknown: "hold" },
  });
  if (!parsed.success)
    return {
      error:
        "상품 설명과 타깃 고객을 입력하고 광고 분야를 선택해 주세요",
    };
  // Public server action fan-out (directory pages + capability RPCs): same shared budget as the search APIs.
  const searchBudget = await reserveRequestBudget("search");
  if (searchBudget) return { error: searchBudget };
  const { product, audience, category, preference, format } = parsed.data;
  const budget = 0; // not asked; 0 keeps the budget factor and gate out of the match
  let confirmedSource:
    { id: string; sourceVersion: string; promptVersion: string } | undefined;
  if (
    ["conditionRequestId", "conditionRevision", "conditionSourceVersion"].some(
      (key) => form.has(key),
    )
  ) {
    const reference = z
      .strictObject({
        id: z.uuid(),
        revision: z.coerce.number().int().min(1).max(1),
        sourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
      })
      .safeParse({
        id: form.get("conditionRequestId"),
        revision: form.get("conditionRevision"),
        sourceVersion: form.get("conditionSourceVersion"),
      });
    if (!reference.success)
      return { error: "확인한 상품 조건을 다시 불러와 주세요" };
    try {
      const actor = await context();
      if (!actor || actor.role !== "brand")
        return { error: "본인 브랜드 계정에서 조건을 확인해주세요" };
      confirmedSource = await confirmedProductConditionContext(
        actor.db,
        reference.data,
        parsed.data,
      );
    } catch {
      return {
        error:
          "상품이나 확인한 조건이 변경됐습니다. 다시 확인하거나 수동으로 추천을 실행해주세요",
      };
    }
  }
  const policy: Policy = {
    category: "hard",
    budget: "hard",
    unknown: "exclude",
    ...parsed.data.policy,
  };
  const keywords = keywordsFrom(product, audience, preference);
  const [profiles, directoryPages] = await Promise.all([
    publicCreators().catch(() => null),
    (async () => {
      if (!configured()) return null;
      try {
        // Up to three pages of the topic's channels so the best keyword matches are not limited to the first 24.
        const db = await supabase();
        const pages: FeaturedChannel[] = [];
        let cursor: string | null = null;
        for (let page = 0; page < 3; page++) {
          const params = new URLSearchParams({ "yt-topic": category });
          if (cursor) params.set("yt-cursor", cursor);
          const result = await readYoutubeDirectory(db, params);
          pages.push(...result.items);
          cursor = result.nextCursor;
          if (!cursor) break;
        }
        return pages;
      } catch {
        return null;
      }
    })(),
  ]);
  if (!profiles && !directoryPages)
    return { error: "후보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요" };
  const categories = category.split("·");
  const tags = [...new Set(preference.split(/[,\s]+/).filter(Boolean))].slice(0, 8);
  // Verification status for every candidate profile (own verified channel, or a labelled example badge).
  const verifiedRefs = new Set<string>();
  if (configured() && profiles?.length) {
    const db = await supabase();
    for (let offset = 0; offset < profiles.length; offset += 100) {
      const r = await Promise.resolve(
        db.rpc("creator_service_badges", { p_creator_refs: profiles.slice(offset, offset + 100).map((c) => c.seed_id) }),
      ).catch(() => ({ data: null }));
      for (const [ref, badge] of Object.entries((r.data ?? {}) as Record<string, { verified?: boolean }>))
        if (badge?.verified) verifiedRefs.add(ref);
    }
  }
  // Real registrations, plus verified example profiles (labelled as examples in the results).
  const eligible = (profiles ?? []).filter(
    (c) =>
      c.is_available === true &&
      c.platforms.includes("youtube") &&
      (!c.is_demo || verifiedRefs.has(c.seed_id)),
  );
  const ranked = rank(
    { category: "", categories, vibes: tags, format, budget_krw: budget, platforms: ["youtube"], policy },
    eligible,
  );
  const capabilities = new Map<string, CollaborationCapability>();
  let capabilityUnavailable = false;
  if (configured()) {
    const db = await supabase();
    for (let offset = 0; offset < ranked.length; offset += 200) {
      const r = await Promise.resolve(
        db.rpc("creator_collaboration_capabilities", {
          p_refs: ranked.slice(offset, offset + 200).map((row) => row.creatorId),
        }),
      ).catch(() => ({ data: null, error: true }));
      const parsed = capabilitySchema.safeParse(r.data);
      if (r.error || !parsed.success) {
        capabilityUnavailable = true;
        break;
      }
      for (const value of parsed.data) capabilities.set(value.id, value);
    }
  }
  const textOf = (c: { name: string; bio: string; categories: string[]; vibes: string[]; formats: string[] }) =>
    [c.name, c.bio, ...c.categories, ...c.vibes, ...c.formats].join(" ");
  const scored = ranked.map((result) => {
    const match = relevance(keywords, textOf(result.creator));
    const verified = verifiedRefs.has(result.creatorId) || (capabilities.get(result.creatorId)?.verified ?? false);
    return { result, match, verified, order: (result.score ?? 0) + Math.min(match.score, 15) };
  });
  // Verified creators come first; within each group, rule score plus keyword relevance decides.
  const connectable = new Set(prioritizeConnectable(ranked, capabilities).map((row) => row.creatorId));
  scored.sort(
    (a, b) =>
      Number(b.verified) - Number(a.verified) ||
      Number(connectable.has(b.result.creatorId)) - Number(connectable.has(a.result.creatorId)) ||
      b.order - a.order,
  );
  const registered = scored.slice(0, 6).map(({ result, match, verified }) => ({
    id: result.creatorId,
    name: result.creator.name,
    score: result.score,
    coverage: result.coverage,
    status: result.status as "eligible" | "hold",
    verified,
    example: result.creator.is_demo,
    contactAvailable: capabilities.get(result.creatorId)?.contactAvailable ?? false,
    keywordHits: match.hits,
    reasons: [
      result.creator.categories.filter((name) => categories.includes(name)).join(" · "),
      result.creator.price_min_krw == null ? "견적 미확인" : result.creator.price_min_krw.toLocaleString("ko-KR") + "원부터",
      ...result.matchedTags,
      ...result.reasons,
    ].filter(Boolean),
    missing: [...new Set([...result.missing, "오디언스 일치 여부", "기간별 평균 조회수"])],
  }));
  // Unregistered public channels: rank the whole fetched pool by keyword relevance, then by size.
  const channelHits: Record<string, string[]> = {};
  const channels = (directoryPages ?? [])
    .filter((channel) => !channel.creator_id)
    .map((channel) => {
      const text = [channel.title, channel.metadata?.description ?? "", ...(channel.videos ?? []).map((video) => video.title)].join(" ");
      const match = relevance(keywords, text);
      channelHits[channel.channel_id] = match.hits;
      return { channel, match };
    })
    .sort((a, b) => b.match.score - a.match.score || (b.channel.subscriber_count ?? 0) - (a.channel.subscriber_count ?? 0))
    .slice(0, 6)
    .map(({ channel }) => channel);
  let aiJobId: string | undefined;
  let aiUnavailable = false;
  let signedOut = false;
  let needsPass = false;
  let wrongRole = false;
  try {
    const actor = await context();
    if (!actor) signedOut = true;
    else if (actor.role !== "brand" && actor.role !== "creator") wrongRole = true;
    else if ( (registered.some((creator) => creator.status === "eligible") || channels.length)) {
      const refs = registered.filter((creator) => creator.status === "eligible");
      // Matched product/audience words let the AI explain candidates with the advertiser's own context.
      const keywordMap: Record<string, string[]> = {};
      for (const creator of refs) keywordMap[creator.id] = (creator.keywordHits ?? []).filter(safeKeyword).slice(0, 2);
      for (const channel of channels) keywordMap[channel.channel_id] = (channelHits[channel.channel_id] ?? []).filter(safeKeyword).slice(0, 2);
      const { data, error } = await actor.db.rpc("brand_recommendation_create", {
        p_refs: refs.map((creator) => creator.id),
        p_channels: channels.map((channel) => channel.channel_id),
        p_category: category,
        p_budget: 100000000,
        p_category_policy: policy.category,
        p_budget_policy: "soft",
        p_format: format,
        p_preferences: tags.filter((tag) => knownVibes.includes(tag as (typeof knownVibes)[number])),
        p_keywords: keywordMap,
      });
      const jobId = z.uuid().safeParse(data);
      if (!error && jobId.success) aiJobId = jobId.data;
      else {
        aiUnavailable = true;
        needsPass = error?.message === "AI_ENTITLEMENT_REQUIRED";
      }
    }
  } catch {
    aiUnavailable = true;
  }
  return {
    brief: { product, audience, category, policy, format, keywords, ...(confirmedSource ? { confirmedSource } : {}) },
    registered,
    channels,
    channelHits,
    ...(aiJobId ? { aiJobId } : {}),
    ...(aiUnavailable ? { aiUnavailable: true } : {}),
    ...(signedOut ? { signedOut: true } : {}),
    ...(needsPass ? { needsPass: true } : {}),
    ...(wrongRole ? { wrongRole: true } : {}),
    incomplete: !profiles || !directoryPages || capabilityUnavailable,
  };
}
