import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";

const MAX_BATCH = 10;

function reason(error: { message: string; code?: string }) {
  if (error.code === "PT409" && error.message === "RECRUITMENT_NOT_OPEN") return "모집 기간이 아니거나 모집 인원이 찼어요";
  if (error.code === "PT429") return "요청이 많아 건너뛰었어요";
  if (error.code === "42501") return "YouTube 소유권 인증이 필요해요";
  if (error.message === "MARKETPLACE_CREDIT_REQUIRED") return "지원권이 필요해요";
  return "지원서를 접수하지 못했어요";
}

/**
 * Sends the same kind of application to several campaigns, one after another, each with its own pitch. One batch is
 * one use of the "캠페인 일괄 지원" service (1 free batch, then the pass). Each campaign succeeds or fails alone.
 */
export const POST = apiRoute("campaignApplications.bulk.post", async (request) => {
  const context = await requireContext();
  if (context.role !== "creator") return fail("인플루언서 계정에서 사용할 수 있습니다", 403);
  const body = await parseBody(
    request,
    z.strictObject({
      applications: z
        .array(z.strictObject({ campaign: z.uuid(), pitch: z.string().trim().min(5).max(2000) }))
        .min(1)
        .max(MAX_BATCH),
    }),
    `지원할 캠페인과 지원 메시지를 확인해주세요 (한 번에 최대 ${MAX_BATCH}건)`,
  );
  const unique = new Map(body.applications.map((a) => [a.campaign, a]));
  const gate = await context.db.rpc("creator_feature_authorize", { p_sku: "bulk_apply" });
  if (gate.error?.message === "AI_ENTITLEMENT_REQUIRED") return fail("무료 일괄 지원 1회를 사용했습니다. 캠페인 일괄 지원권을 구매해주세요", 402);
  if (gate.error) failDatabase(gate.error, "일괄 지원을 시작하지 못했습니다. 잠시 후 다시 시도해주세요");

  const results: { campaign: string; ok: boolean; message: string }[] = [];
  let stopped = false;
  for (const { campaign, pitch } of unique.values()) {
    if (stopped) {
      results.push({ campaign, ok: false, message: "요청 한도에 도달해 건너뛰었어요" });
      continue;
    }
    const { error } = await context.db.rpc("marketplace_action", { p_action: "apply", p_campaign: campaign, p_pitch: pitch });
    if (error?.code === "PT429") stopped = true;
    results.push(error ? { campaign, ok: false, message: reason(error) } : { campaign, ok: true, message: "지원서를 보냈어요" });
  }
  return NextResponse.json(
    { sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
