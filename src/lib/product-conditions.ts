import { z } from "zod";
import { redact } from "./ai";
import values from "./product-condition-values.json";

export const productConditionSource = z.strictObject({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(1200),
  audience: z.string().trim().max(160).default(""),
});
const evidence = {
  field: z.enum(["name", "description", "audience"]),
  quote: z.string().min(2).max(120),
};
const productConditionProposalBase = z.strictObject({
  sourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
  sourceContract: z.literal("unbound-product-text-v1"),
  promptVersion: z.literal("product-conditions-v2"),
  runtimeVersion: z.enum(["ollama-qwen3-local-v2", "ollama-qwen3-14b-gpu-v3"]),
  model: z.enum(["qwen3:1.7b-q4_K_M", "qwen3:14b-q4_K_M"]),
  usage: z.strictObject({
    inputTokens: z.number().int().min(0).max(4096),
    outputTokens: z.number().int().min(0).max(650),
    durationNs: z.number().int().min(0).max(240000000000),
  }),
  requiresConfirmation: z.literal(true),
  applied: z.literal(false),
  omitted: z.number().int().min(0).max(8),
  suggestions: z
    .array(
      z.discriminatedUnion("kind", [
        z.strictObject({
          kind: z.literal("category"),
          value: z.enum(values.category as [string, ...string[]]),
          ...evidence,
        }),
        z.strictObject({
          kind: z.literal("vibe"),
          value: z.enum(values.vibe as [string, ...string[]]),
          ...evidence,
        }),
        z.strictObject({
          kind: z.literal("format"),
          value: z.enum(values.format as [string, ...string[]]),
          ...evidence,
        }),
      ]),
    )
    .max(8),
});
const modelVersion = <T extends { model: string; runtimeVersion: string }>(value: T, ctx: z.RefinementCtx) => {
  if (!((value.model === "qwen3:1.7b-q4_K_M" && value.runtimeVersion === "ollama-qwen3-local-v2") ||
    (value.model === "qwen3:14b-q4_K_M" && value.runtimeVersion === "ollama-qwen3-14b-gpu-v3"))) {
    ctx.addIssue({ code: "custom", message: "Model/runtime provenance mismatch" });
  }
};
export const productConditionProposal = productConditionProposalBase.superRefine(modelVersion);
export const ownedProductConditionProposal = productConditionProposalBase.extend({
  sourceContract: z.literal("owned-product-v1"),
  modelSourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
}).superRefine(modelVersion);
export type ProductConditionSuggestion = z.infer<
  typeof productConditionProposal
>["suggestions"][number];
const suggestion = productConditionProposal.shape.suggestions.element;
export const productConditionPageSchema = z
  .strictObject({
    id: z.uuid(),
    productId: z.uuid(),
    sourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
    source: productConditionSource,
    expiresAt: z.iso.datetime({ offset: true }),
    status: z.enum([
      "queued",
      "running",
      "done",
      "failed",
      "stale",
      "disabled",
    ]),
    decision: z.enum(["pending", "confirmed", "dismissed"]),
    revision: z.union([z.literal(0), z.literal(1)]),
    selected: z.array(suggestion).max(8),
    output: ownedProductConditionProposal.nullable(),
  })
  .superRefine((page, ctx) => {
    const output = page.output;
    if (
      (page.decision === "pending"
        ? page.revision !== 0 || page.selected.length !== 0
        : page.revision !== 1) ||
      (page.decision === "confirmed" && page.selected.length === 0) ||
      (page.decision === "dismissed" && page.selected.length !== 0) ||
      (page.status === "done") !== Boolean(output) ||
      (output &&
        (output.sourceVersion !== page.sourceVersion ||
          page.selected.some(
            (item) =>
              !output.suggestions.some(
                (candidate) =>
                  JSON.stringify(candidate) === JSON.stringify(item),
              ),
          )))
    )
      ctx.addIssue({
        code: "custom",
        message: "Invalid product condition state",
      });
    for (const rows of [output?.suggestions ?? [], page.selected]) {
      const keys = new Set<string>();
      for (const row of rows) {
        const key = `${row.kind}:${row.value}`;
        if (
          keys.has(key) ||
          !redact(page.source[row.field]).includes(row.quote) ||
          !row.quote.includes(row.value)
        )
          ctx.addIssue({ code: "custom", message: "Invalid product evidence" });
        keys.add(key);
      }
    }
    for (const kind of ["category", "format"])
      if (page.selected.filter((item) => item.kind === kind).length > 1)
        ctx.addIssue({
          code: "custom",
          message: "Ambiguous confirmed condition",
        });
  });
export type ProductConditionPage = z.infer<typeof productConditionPageSchema>;

// The future server producer supplies its own RLS-checked product source and stored
// fingerprint. Neither this text contract nor a caller/model proves ownership.
export function validateProductConditionProposal(
  raw: unknown,
  source: unknown,
  expectedSourceVersion: string,
) {
  const input = productConditionSource.parse(source),
    proposal = productConditionProposal.parse(raw);
  if (proposal.sourceVersion !== expectedSourceVersion)
    throw Error("PRODUCT_SOURCE_CHANGED");
  const seen = new Set<string>();
  for (const row of proposal.suggestions) {
    const key = `${row.kind}:${row.value}`;
    if (
      seen.has(key) ||
      !redact(input[row.field]).includes(row.quote) ||
      !row.quote.includes(row.value)
    )
      throw Error("PRODUCT_EVIDENCE_INVALID");
    seen.add(key);
  }
  return proposal;
}
