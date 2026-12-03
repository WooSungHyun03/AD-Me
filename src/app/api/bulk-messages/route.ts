import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";

export const GET = apiRoute("bulk-messages.get", async () => {
  const c = await requireContext();
  if (c.role !== "brand") fail("광고주 계정으로 이용할 수 있습니다", 403);
  const [{ data: creators, error }, { data: history, error: historyError }, { data: campaigns, error: campaignError }] = await Promise.all([
    c.db.rpc("bulk_message_contactable_creators"),
    c.db.rpc("bulk_ad_message_history"),
    c.db.from("campaigns").select("id,brief").eq("owner_id", c.user.id).limit(50),
  ]);
  if (error) failDatabase(error, "크리에이터 목록을 불러오지 못했습니다");
  if (historyError) failDatabase(historyError, "발송 내역을 불러오지 못했습니다");
  if (campaignError) failDatabase(campaignError, "캠페인 목록을 불러오지 못했습니다");
  const registered = Array.isArray(creators) ? creators : [];
  return NextResponse.json({ creators: registered, history: history ?? [], campaigns: (campaigns ?? []).map(c => ({ id:c.id, title: typeof c.brief?.title === "string" ? c.brief.title : "캠페인", product: typeof c.brief?.product === "string" ? c.brief.product : "", category: typeof c.brief?.category === "string" ? c.brief.category : "", goal: typeof c.brief?.goal === "string" ? c.brief.goal : "" })) }, { headers: { "Cache-Control": "no-store" } });
});

export const POST = apiRoute("bulk-messages.post", async (request) => {
  const c = await requireContext();
  if (c.role !== "brand") fail("광고주 계정으로 이용할 수 있습니다", 403);
  const body = await parseBody(request, z.strictObject({ key: z.uuid(), creatorIds: z.array(z.string().min(1).max(128)).min(1).max(50), message: z.string().trim().min(1).max(3000), campaignId: z.uuid().nullable().optional() }).superRefine((value, ctx) => { if (value.campaignId && value.message.trim().length > 2948) ctx.addIssue({ code: "custom", path: ["message"], message: "캠페인 링크를 포함하면 메시지를 2,948자 이하로 작성해주세요" }); }), "발송 내용을 확인해주세요");
  const { data, error } = await c.db.rpc("bulk_ad_message_send", { p_key: body.key, p_creator_refs: body.creatorIds, p_body: body.message, p_campaign: body.campaignId ?? null });
  if (error?.message === "ADVERTISER_REGISTRATION_REQUIRED") fail("먼저 광고주 프로필을 등록해주세요", 403);
  if (error && (error.code === "PT402" || /CREDIT_REQUIRED/.test(error.message))) fail("광고 메시지 발송권 잔액이 부족합니다", 402);
  if (error) failDatabase(error, "메시지를 발송하지 못했습니다");
  return NextResponse.json(data, { status: 201 });
});
