import { z } from "zod";

/**
 * Shared rules for the "AI review" step of both recommendation surfaces.
 * Rules may only prefilter candidates and supply evidence; the list that is
 * shown as "recommended" and its reasons come from a validated AI result.
 */

/** Outcome of watching one AI job. null while it is still queued/running. */
export type AiPollOutcome = "done" | "failed" | "invalid" | "timeout" | null;

export type AiReviewPhase =
  | "empty" /* no candidate to review */
  | "pending" /* job queued/running */
  | "waiting" /* still queued after the wait budget; worker may be offline */
  | "ready" /* validated AI result available */
  | "failed" /* job failed or returned invalid output */
  | "unavailable" /* job could not be queued (feature off, error) */
  | "needs_pass" /* free trial used up */
  | "wrong_role"
  | "signed_out";

export function aiReviewPhase(input: {
  candidateCount: number;
  signedOut?: boolean;
  wrongRole?: boolean;
  needsPass?: boolean;
  unavailable?: boolean;
  jobId?: string | null;
  outcome?: AiPollOutcome;
}): AiReviewPhase {
  if (input.signedOut) return "signed_out";
  if (input.wrongRole) return "wrong_role";
  if (input.candidateCount <= 0) return "empty";
  if (input.needsPass) return "needs_pass";
  if (input.unavailable || !input.jobId) return "unavailable";
  switch (input.outcome) {
    case "done":
      return "ready";
    case "failed":
    case "invalid":
      return "failed";
    case "timeout":
      return "waiting";
    default:
      return "pending";
  }
}

/** Copy for every non-ready phase. Never describes rule output as AI output. */
export const aiPhaseCopy: Record<
  Exclude<AiReviewPhase, "ready" | "empty">,
  { title: string; detail: string; retry: boolean }
> = {
  pending: {
    title: "AI가 후보를 검토하고 있어요",
    detail: "검토가 끝나면 AI가 고른 순서와 이유가 표시돼요",
    retry: false,
  },
  waiting: {
    title: "AI 분석 대기 중이에요",
    detail:
      "AI 작업이 아직 시작되지 않았어요. 요청은 대기열에 남아 있으니 잠시 후 다시 확인해주세요",
    retry: true,
  },
  failed: {
    title: "AI 분석을 지금 사용할 수 없어요",
    detail: "AI 검토가 완료되지 않았어요. 다시 시도해주세요",
    retry: true,
  },
  unavailable: {
    title: "AI 분석을 지금 사용할 수 없어요",
    detail: "AI 요청을 접수하지 못했어요. 잠시 후 다시 시도해주세요",
    retry: true,
  },
  needs_pass: {
    title: "무료 체험 3회를 모두 사용했어요",
    detail: "AI 탐색권을 구매하면 AI 검토를 계속 받을 수 있어요",
    retry: false,
  },
  wrong_role: {
    title: "AI 추천은 해당 역할의 계정에서 사용할 수 있어요",
    detail: "알맞은 계정으로 로그인하면 AI가 후보를 검토해요",
    retry: false,
  },
  signed_out: {
    title: "로그인하면 AI가 후보를 검토해요",
    detail: "AI 추천은 로그인한 계정에서 사용할 수 있어요",
    retry: false,
  },
};

export const NON_AI_LIST_LABEL = "기본 정렬(AI 미사용)";

/** Ids the AI returned that are not in the candidate set (hallucinated or stale). */
export function unknownIds(
  returned: readonly string[],
  candidateIds: readonly string[],
): string[] {
  const known = new Set(candidateIds);
  return returned.filter((id) => !known.has(id));
}

/** True only when every returned id is a known candidate and none repeats. */
export function allIdsKnown(
  returned: readonly string[],
  candidateIds: readonly string[],
): boolean {
  return (
    unknownIds(returned, candidateIds).length === 0 &&
    new Set(returned).size === returned.length
  );
}

/**
 * Build the shown list strictly from the AI result. Items come back in the
 * AI's order with the AI's reason. Returns null when there is no valid AI
 * result or it names an id outside the candidate set, so callers cannot fall
 * back to rule order by accident.
 */
export function aiRankedList<T>(
  items: readonly T[],
  identify: (item: T) => string,
  result: { items: ReadonlyArray<{ id: string; reason: string }> } | null,
): Array<{ item: T; reason: string }> | null {
  if (!result) return null;
  const byId = new Map(items.map((item) => [identify(item), item]));
  if (
    !allIdsKnown(
      result.items.map((entry) => entry.id),
      [...byId.keys()],
    )
  )
    return null;
  return result.items.map((entry) => ({
    item: byId.get(entry.id)!,
    reason: entry.reason,
  }));
}

/** Creator-mode single-candidate review output (matches /api/intelligence/creator-affinity). */
export const creatorAffinityOutputSchema = z
  .strictObject({
    idea: z.string().min(40).max(300),
    model: z.enum(["qwen3:1.7b-q4_K_M", "qwen3:14b-q4_K_M"]),
    promptVersion: z.literal("creator-affinity-v1"),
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
  .superRefine((value, ctx) => {
    if (
      !(
        (value.model === "qwen3:1.7b-q4_K_M" &&
          value.runtimeVersion === "ollama-qwen3-local-v2") ||
        (value.model === "qwen3:14b-q4_K_M" &&
          value.runtimeVersion === "ollama-qwen3-14b-gpu-v3")
      )
    )
      ctx.addIssue({ code: "custom", message: "Model/runtime mismatch" });
  });
export type CreatorAffinityOutput = z.infer<typeof creatorAffinityOutputSchema>;

/** Client-side check of a polled creator review. */
export function validateCreatorAffinityOutput(
  value: unknown,
): CreatorAffinityOutput | null {
  const parsed = creatorAffinityOutputSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Per-candidate creator review state, as seen by the UI. */
export type CreatorReview =
  | { state: "pending"; jobId?: string }
  | { state: "waiting"; jobId: string }
  | { state: "done"; jobId: string; idea: string }
  | { state: "failed" }
  | { state: "needs_pass" };

/**
 * Creator-mode list split: only candidates whose AI review finished are
 * "recommended". Everything else is a labelled, non-AI candidate.
 */
export function splitCreatorList<T extends { id: string }>(
  pool: readonly T[],
  reviews: Record<string, CreatorReview | undefined>,
): { recommended: Array<T & { idea: string }>; others: T[] } {
  const recommended: Array<T & { idea: string }> = [];
  const others: T[] = [];
  for (const candidate of pool) {
    const review = reviews[candidate.id];
    if (review?.state === "done")
      recommended.push({ ...candidate, idea: review.idea });
    else others.push(candidate);
  }
  return { recommended, others };
}

/** Overall phase for creator mode derived from the auto-reviewed candidates. */
export function creatorReviewPhase(
  reviewedIds: readonly string[],
  reviews: Record<string, CreatorReview | undefined>,
): AiReviewPhase {
  if (!reviewedIds.length) return "empty";
  const states = reviewedIds.map((id) => reviews[id]?.state ?? "pending");
  if (states.includes("done")) return "ready";
  if (states.includes("needs_pass")) return "needs_pass";
  if (states.every((state) => state === "failed")) return "failed";
  if (states.includes("pending")) return "pending";
  return "waiting";
}
