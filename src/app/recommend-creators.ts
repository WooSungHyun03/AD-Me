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
import { confirmedProductConditionContext } from "@/lib/product-condition-workflow";
import { publicCreators } from "@/lib/data";
import type { FeaturedChannel } from "@/lib/featured-youtube";
import { readYoutubeDirectory } from "@/lib/youtube-directory";
import { configured, supabase } from "@/lib/supabase";
import { publicTopicOptions } from "@/lib/public-youtube-topics";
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
  budget: z.coerce.number().int().min(10000).max(100000000),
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
    budget: number;
    policy: Policy;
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
    contactAvailable?: boolean;
    aiReason?: string;
  }>;
  channels?: FeaturedChannel[];
  incomplete?: boolean;
  aiJobId?: string;
  aiUnavailable?: boolean;
  signedOut?: boolean;
  needsPass?: boolean;
};

export async function recommendCreators(
  _previous: RecommendationState,
  form: FormData,
): Promise<RecommendationState> {
  const parsed = input.safeParse({
    product: form.get("product"),
    audience: form.get("audience"),
    category: form.get("category"),
    budget: form.get("budget"),
    preference: form.get("preference"),
    format: form.get("format") ?? "",
    policy: {
      category: form.get("categoryPolicy") ?? "hard",
      budget: form.get("budgetPolicy") ?? "hard",
      unknown: form.get("unknownPolicy") ?? "exclude",
    },
  });
  if (!parsed.success)
    return {
      error:
        "상품과 타깃을 입력하고, 콘텐츠 분야와 1만~1억 원의 예산을 확인해 주세요",
    };
  const { product, audience, category, budget, preference, format } =
    parsed.data;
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
  const [profiles, publicDirectory] = await Promise.all([
    publicCreators().catch(() => null),
    (async () => {
      if (!configured()) return null;
      try {
        return await readYoutubeDirectory(
          await supabase(),
          new URLSearchParams({ "yt-topic": category }),
        );
      } catch {
        return null;
      }
    })(),
  ]);
  if (!profiles && !publicDirectory)
    return { error: "후보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요" };
  const categories = category.split("·");
  const tags = [...new Set(preference.split(/[,\s]+/).filter(Boolean))].slice(
    0,
    8,
  );
  const eligible = (profiles ?? []).filter(
    (c) =>
      !c.is_demo && c.is_available === true && c.platforms.includes("youtube"),
  );
  const ranked = rank(
    {
      category: "",
      categories,
      vibes: tags,
      format,
      budget_krw: budget,
      platforms: ["youtube"],
      policy,
    },
    eligible,
  );
  const capabilities = new Map<string, CollaborationCapability>();
  let capabilityUnavailable = false;
  if (configured()) {
    const db = await supabase();
    for (let offset = 0; offset < ranked.length; offset += 200) {
      const r = await Promise.resolve(
        db.rpc("creator_collaboration_capabilities", {
          p_refs: ranked
            .slice(offset, offset + 200)
            .map((row) => row.creatorId),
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
  const registered = prioritizeConnectable(ranked, capabilities)
    .slice(0, 6)
    .map((result) => ({
      id: result.creatorId,
      name: result.creator.name,
      score: result.score,
      coverage: result.coverage,
      status: result.status as "eligible" | "hold",
      verified: capabilities.get(result.creatorId)?.verified ?? false,
      contactAvailable:
        capabilities.get(result.creatorId)?.contactAvailable ?? false,
      reasons: [
        result.creator.categories
          .filter((name) => categories.includes(name))
          .join(" · "),
        result.creator.price_min_krw == null
          ? "견적 미확인"
          : result.creator.price_min_krw.toLocaleString("ko-KR") + "원부터",
        ...result.matchedTags,
        ...result.reasons,
      ],
      missing: [
        ...new Set([
          ...result.missing,
          "오디언스 일치 여부",
          "기간별 평균 조회수",
        ]),
      ],
    }));
  const channels = (publicDirectory?.items ?? [])
    .filter((channel) => !channel.creator_id)
    .slice(0, 6);
  let aiJobId: string | undefined;
  let aiUnavailable = false;
  let signedOut = false;
  let needsPass = false;
  try {
    const actor = await context();
    if (!actor) signedOut = true;
    else if (actor.role === "brand" && (registered.some((creator) => creator.status === "eligible") || channels.length)) {
      const { data, error } = await actor.db.rpc("brand_recommendation_create", {
        p_refs: registered.filter((creator) => creator.status === "eligible").map((creator) => creator.id),
        p_channels: channels.map((channel) => channel.channel_id),
        p_category: category,
        p_budget: budget,
        p_category_policy: policy.category,
        p_budget_policy: policy.budget,
        p_format: format,
        p_preferences: tags.filter((tag) => knownVibes.includes(tag as (typeof knownVibes)[number])),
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
    brief: {
      product,
      audience,
      category,
      budget,
      policy,
      format,
      ...(confirmedSource ? { confirmedSource } : {}),
    },
    registered,
    channels,
    ...(aiJobId ? { aiJobId } : {}),
    ...(aiUnavailable ? { aiUnavailable: true } : {}),
    ...(signedOut ? { signedOut: true } : {}),
    ...(needsPass ? { needsPass: true } : {}),
    incomplete: !profiles || !publicDirectory || capabilityUnavailable,
  };
}
