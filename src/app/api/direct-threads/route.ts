import { NextResponse } from "next/server";
import { z } from "zod";
import {
  apiRoute,
  fail,
  failDatabase,
  parseBody,
  requireContext,
} from "@/lib/api";
export const POST = apiRoute("direct-threads.post", async (req) => {
  const c = await requireContext();
  const b = await parseBody(
    req,
    z.strictObject({
      context: z.enum(["campaign", "collab", "creator"]),
      contextId: z.string().trim().min(1).max(200),
    }),
    "문의 항목을 확인해주세요",
  );
  if (b.context !== "creator" && !z.uuid().safeParse(b.contextId).success)
    fail("문의 항목을 확인해주세요", 422);
  const { data, error } = await c.db.rpc("direct_thread_start", {
    p_context: b.context,
    p_context_id: b.contextId,
  });
  if (error?.message === "blocked" || error?.message === "contact_restricted")
    fail("이 상대와는 더 이상 연락할 수 없습니다", 403);
  if (error?.message === "MARKETPLACE_CREDIT_REQUIRED")
    fail("대화 이용권이 필요합니다", 402);
  if (error?.message === "rate_limited") fail("잠시 후 다시 시도해주세요", 429);
  if (error) failDatabase(error, "채팅을 시작하지 못했습니다");
  if (!z.uuid().safeParse(data).success)
    fail("채팅 응답을 확인하지 못했습니다", 503);
  return NextResponse.json({ id: data }, { status: 201 });
});
export const GET = apiRoute("direct-threads.get", async () => {
  const c = await requireContext();
  const { data, error } = await c.db.rpc("direct_thread_list");
  if (error) failDatabase(error, "대화 목록을 불러오지 못했습니다");
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
});
