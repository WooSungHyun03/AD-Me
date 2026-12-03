import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, parseInput, requireContext } from "@/lib/api";
import { LookupError, lookupChannel, parseChannelRef } from "@/lib/youtube-channel-lookup";
import { draftSource, templateDraft, type DraftFacts } from "@/lib/message-draft";

const target = z.enum(["광고사", "인플루언서", "협업 공고", "캠페인"]);
const body = z.union([
  z.strictObject({ source: z.literal("channel"), url: z.string().trim().min(3).max(240), target }),
  z.strictObject({ source: z.literal("product"), product: z.string().trim().min(1).max(120), description: z.string().trim().max(400).default(""), category: z.string().trim().max(40).default(""), target }),
]);

/**
 * Writes the first message of a bulk send. Creators: from their YouTube channel. Advertisers: from the ad product.
 * The text comes from the local model (poll with GET); when the model step cannot start, a clearly labelled basic
 * template is returned instead so the writer is never stuck.
 */
export const POST = apiRoute("intelligence.messageDraft.post", async (request) => {
  const context = await requireContext();
  const input = await parseBody(request, body, "문안을 만들 정보를 확인해주세요");
  let facts: DraftFacts;
  if (input.source === "channel") {
    if (context.role !== "creator") return fail("인플루언서 계정에서 YouTube 채널로 작성할 수 있습니다", 403);
    const ref = parseChannelRef(input.url);
    if (!ref) return fail("youtube.com/@채널명 또는 youtube.com/channel/… 형태의 주소를 입력해주세요", 422);
    try {
      const channel = await lookupChannel(ref);
      facts = { who: "creator", name: channel.title, about: channel.description ?? "", topics: channel.topics, subs: channel.subscribers, goal: input.target, extra: "" };
    } catch (error) {
      if (error instanceof LookupError) return fail(error.message, error.kind === "not_found" ? 404 : error.kind === "quota" ? 429 : 503);
      throw error;
    }
  } else {
    if (context.role !== "brand") return fail("광고주 계정에서 광고 상품으로 작성할 수 있습니다", 403);
    facts = { who: "brand", name: input.product, about: input.description, topics: input.category ? [input.category] : [], subs: null, goal: input.target, extra: input.category };
  }
  const created = await context.db.rpc("message_draft_create", { p_source: draftSource(facts) });
  if (created.error || typeof created.data !== "string")
    return NextResponse.json({ runId: null, fallback: templateDraft(facts) }, { headers: { "Cache-Control": "private, no-store" } });
  return NextResponse.json({ runId: z.uuid().parse(created.data), fallback: templateDraft(facts) }, { headers: { "Cache-Control": "private, no-store" } });
});

const outputSchema = z.strictObject({
  draft: z.string().min(40).max(700),
  model: z.enum(["qwen3:1.7b-q4_K_M", "qwen3:14b-q4_K_M"]),
  promptVersion: z.literal("message-draft-v1"),
  runtimeVersion: z.enum(["ollama-qwen3-local-v2", "ollama-qwen3-14b-gpu-v3"]),
  sourceVersion: z.string().regex(/^[a-f0-9]{64}$/),
  usage: z.strictObject({ inputTokens: z.number().int(), outputTokens: z.number().int(), durationNs: z.number().int() }),
});

export const GET = apiRoute("intelligence.messageDraft.get", async (request) => {
  const context = await requireContext();
  const id = parseInput(z.uuid(), new URL(request.url).searchParams.get("id"), "요청 번호를 확인해주세요");
  const { data, error } = await context.db.rpc("message_draft_get", { p_id: id });
  if (error) failDatabase(error, "문안 작성 상태를 불러오지 못했습니다");
  const parsed = z.strictObject({ id: z.uuid(), status: z.enum(["queued", "running", "done", "failed"]), output: outputSchema.nullable() }).safeParse(data);
  if (!parsed.success) fail("문안 응답을 확인할 수 없습니다", 503);
  return NextResponse.json({ id: parsed.data.id, status: parsed.data.status, draft: parsed.data.output?.draft ?? null }, { headers: { "Cache-Control": "private, no-store" } });
});
