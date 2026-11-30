import { jobsSchema } from "@/app/jobs/model";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  apiRoute,
  fail,
  failDatabase,
  parseBody,
  requireContext,
} from "@/lib/api";
import { privateActivityAllowed } from "@/lib/private-activity";

export const POST = apiRoute("private-activity.application", async (req) => {
  if (!(await privateActivityAllowed()))
    fail("페이지를 찾을 수 없습니다.", 404);
  const c = await requireContext();
  const input = await parseBody(
    req,
    z.strictObject({
      campaignId: z.uuid(),
      pitch: z.string().trim().min(10).max(2000),
      status: z.enum(["submitted", "cancelled"]),
    }),
    "지원 내용을 10~2,000자로 입력해주세요.",
  );
  const { data, error: campaignError } = await c.db.rpc("marketplace_board", {
    p_id: input.campaignId,
  });
  if (campaignError)
    failDatabase(campaignError, "캠페인을 확인하지 못했습니다.");
  const rows = jobsSchema.safeParse(data);
  if (
    !rows.success ||
    !rows.data.some((row) => row.id === input.campaignId && row.is_example)
  )
    fail("캠페인을 찾을 수 없습니다.", 404);
  const { error } = await c.db.from("private_campaign_applications").upsert(
    {
      owner_id: c.user.id,
      campaign_id: input.campaignId,
      pitch: input.pitch,
      status: input.status,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "owner_id,campaign_id" },
  );
  if (error) failDatabase(error, "지원 내용을 저장하지 못했습니다.");
  return NextResponse.json({ ok: true, status: input.status });
});
