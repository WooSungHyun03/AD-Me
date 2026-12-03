import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";

export const POST = apiRoute("direct-threads.safety", async (request) => {
  const c = await requireContext();
  const id = new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "";
  if (!z.uuid().safeParse(id).success) fail("대화를 찾을 수 없습니다", 404);
  const body = await parseBody(request, z.strictObject({ action: z.enum(["block", "report"]), messageId: z.uuid().optional(), reason: z.string().trim().min(10).max(2000).optional() }), "신고 사유를 10자 이상 입력해주세요");
  const { error } = await c.db.rpc("direct_thread_safety", { p_thread: id, p_action: body.action, p_message: body.messageId ?? null, p_reason: body.reason ?? null });
  if (error?.code === "42501") fail("대화를 찾을 수 없습니다", 404);
  if (error) failDatabase(error, "요청을 처리하지 못했습니다");
  return NextResponse.json({ ok: true });
});
