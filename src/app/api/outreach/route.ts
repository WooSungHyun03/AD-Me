import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";

const MAX_BATCH = 20;
type Db = Awaited<ReturnType<typeof requireContext>>["db"];

const targetSchema = z.strictObject({
  kind: z.enum(["campaign", "brand", "collab", "creator"]),
  id: z.string().trim().min(1).max(200),
  name: z.string().trim().max(120).default(""),
});

/** A brand is reached through one of its open campaigns (the conversation belongs to that campaign). */
async function openCampaignOf(db: Db, brandId: string) {
  if (!z.uuid().safeParse(brandId).success) return null;
  const { data } = await db.rpc("campaign_directory_page", { p_filters: { open: true, brand: brandId, sort: "deadline" }, p_cursor: null, p_limit: 1 });
  const first = (data as { items?: { id?: unknown }[] } | null)?.items?.[0]?.id;
  return typeof first === "string" ? first : null;
}

function reasonOf(error: { message: string; code?: string }) {
  if (error.message === "blocked" || error.message === "contact_restricted") return "더 이상 연락할 수 없는 상대예요";
  if (error.message === "rate_limited" || error.code === "PT429") return "요청이 많아 건너뛰었어요";
  if (error.code === "P0002" || error.message === "not found") return "지금은 연락할 수 없는 대상이에요";
  if (error.message === "self conversation") return "내 항목이라 건너뛰었어요";
  if (error.code === "PT409") return "모집 기간이 아니거나 모집 인원이 찼어요";
  if (error.code === "42501") return "보낼 수 없는 대상이에요";
  return "보내지 못했어요";
}

/**
 * Bulk outreach (any signed-in account): one introduction/application text to many recommended or saved recipients.
 * Campaigns receive a formal application; brands, collaboration posts and other creators receive a chat message
 * in a conversation tied to that item. One batch counts once as a "일괄 지원" use; every recipient succeeds or fails alone.
 */
export const POST = apiRoute("outreach.post", async (request) => {
  const context = await requireContext();
  if (context.role !== "creator" && context.role !== "brand") fail("로그인한 계정에서 이용할 수 있습니다", 403);
  const body = await parseBody(
    request,
    z.strictObject({ targets: z.array(targetSchema).min(1).max(MAX_BATCH), message: z.string().trim().min(5).max(2000) }),
    `받는 대상과 메시지(5자 이상)를 확인해주세요 (한 번에 최대 ${MAX_BATCH}곳)`,
  );
  // Same entitlement for every account: the bulk-send pass is required (no role gets an unmetered path).
  const gate = await context.db.rpc("creator_feature_authorize", { p_sku: "bulk_apply" });
  if (gate.error?.message === "AI_ENTITLEMENT_REQUIRED") fail("일괄 발송권이 필요합니다. 요금제에서 구매해주세요", 402);
  if (gate.error) failDatabase(gate.error, "일괄 발송을 시작하지 못했습니다. 잠시 후 다시 시도해주세요");

  const seen = new Set<string>();
  const results: { kind: string; id: string; name: string; ok: boolean; message: string }[] = [];
  let stopped = false;
  for (const target of body.targets) {
    const key = `${target.kind}:${target.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const row = { kind: target.kind, id: target.id, name: target.name };
    if (stopped) {
      results.push({ ...row, ok: false, message: "요청 한도에 도달해 건너뛰었어요" });
      continue;
    }
    const text = body.message.replaceAll("{이름}", target.name || "담당자").slice(0, 2000);
    try {
      let campaign = target.kind === "campaign" ? target.id : null;
      if (target.kind === "brand") {
        campaign = await openCampaignOf(context.db, target.id);
        if (!campaign) {
          results.push({ ...row, ok: false, message: "모집 중인 캠페인이 없어 연락할 수 없어요" });
          continue;
        }
      }
      if (target.kind === "campaign" && context.role === "creator") {
        const { error } = await context.db.rpc("marketplace_action", { p_action: "apply", p_campaign: campaign, p_pitch: text });
        if (error?.code === "PT429") stopped = true;
        results.push(error ? { ...row, ok: false, message: reasonOf(error) } : { ...row, ok: true, message: "지원서를 보냈어요" });
        continue;
      }
      const ctx = target.kind === "brand" ? "campaign" : target.kind;  // campaigns: non-creator accounts reach the owner by chat instead of an application
      const ctxId = target.kind === "brand" ? campaign! : target.id;
      const thread = await context.db.rpc("direct_thread_start", { p_context: ctx, p_context_id: ctxId });
      if (thread.error || typeof thread.data !== "string") {
        if (thread.error?.message === "rate_limited") stopped = true;
        results.push({ ...row, ok: false, message: reasonOf(thread.error ?? { message: "" }) });
        continue;
      }
      const sent = await context.db.rpc("direct_message_send", { p_thread: thread.data, p_key: randomUUID(), p_body: text });
      if (sent.error?.message === "rate_limited") stopped = true;
      results.push(sent.error ? { ...row, ok: false, message: reasonOf(sent.error) } : { ...row, ok: true, message: "메시지를 보냈어요" });
    } catch {
      results.push({ ...row, ok: false, message: "보내지 못했어요" });
    }
  }
  return NextResponse.json(
    { owner: context.user.id, sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
});
