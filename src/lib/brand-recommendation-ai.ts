import { z } from "zod";

export const recommendationAiResultSchema = z
  .strictObject({
    items: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(120),
          reason: z.string().min(20).max(180),
        }),
      )
      .min(1)
      .max(12),
    model: z.enum(["qwen3:1.7b-q4_K_M", "qwen3:14b-q4_K_M"]),
    promptVersion: z.literal("brand-recommendation-v1"),
    runtimeVersion: z.enum([
      "ollama-qwen3-local-v2",
      "ollama-qwen3-14b-gpu-v3",
    ]),
    sourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
    usage: z.strictObject({
      inputTokens: z.number().int().min(0).max(4096),
      outputTokens: z.number().int().min(0).max(650),
      durationNs: z.number().int().min(0).max(240_000_000_000),
    }),
  })
  .superRefine((result, ctx) => {
    if (!(
      (result.model === "qwen3:1.7b-q4_K_M" &&
        result.runtimeVersion === "ollama-qwen3-local-v2") ||
      (result.model === "qwen3:14b-q4_K_M" &&
        result.runtimeVersion === "ollama-qwen3-14b-gpu-v3")
    ))
      ctx.addIssue({ code: "custom", message: "Model/runtime mismatch" });
    const seen = new Set<string>();
    for (const item of result.items) {
      if (
        seen.has(item.id) ||
        /[0-9０-９]|https?:\/\/|www\.|[\w.+-]+@[\w-]+\.[\w.-]+|(구독자|팔로워|조회수|오디언스|시청자|고객|소비자|연락|전화|이메일|메일|DM|URL|매출|성과|효과|효능|성공|성장률)/i.test(
          item.reason,
        ) ||
        !/[가-힣]/.test(item.reason)
      )
        ctx.addIssue({
          code: "custom",
          message: "Invalid recommendation item",
        });
      seen.add(item.id);
    }
  });
export type RecommendationAiResult = z.infer<
  typeof recommendationAiResultSchema
>;

/** Accept only a complete permutation of the already-generated candidate set. */
export function validateRecommendationAiResult(
  value: unknown,
  candidateIds: string[],
): RecommendationAiResult | null {
  if (
    !candidateIds.length ||
    new Set(candidateIds).size !== candidateIds.length
  )
    return null;
  const parsed = recommendationAiResultSchema.safeParse(value);
  if (!parsed.success) return null;
  const got = parsed.data.items.map((item) => item.id);
  return got.length === candidateIds.length &&
    new Set(got).size === got.length &&
    got.every((id) => candidateIds.includes(id))
    ? parsed.data
    : null;
}

/** Reorder only the existing list; invalid or missing AI output preserves rule order. */
export function applyRecommendationAiOrder<
  T extends { id?: string; channel_id?: string },
>(
  items: T[],
  result: RecommendationAiResult | null,
): Array<T & { aiReason?: string }> {
  const identify = (item: T) => item.id ?? item.channel_id ?? "";
  if (
    !result ||
    items.some(
      (item) =>
        !identify(item) ||
        !result.items.some((entry) => entry.id === identify(item)),
    )
  )
    return items;
  const index = new Map(result.items.map((item, i) => [item.id, i]));
  const reasons = new Map(result.items.map((item) => [item.id, item.reason]));
  return [...items]
    .sort((a, b) => index.get(identify(a))! - index.get(identify(b))!)
    .map((item) => ({ ...item, aiReason: reasons.get(identify(item)) }));
}
