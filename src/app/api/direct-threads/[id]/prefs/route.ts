import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";

// Pin, unpin or leave a conversation (leaving hides it until a new message arrives).
export const POST = apiRoute("direct-threads.prefs.post", async (req) => {
  const c = await requireContext();
  const id = new URL(req.url).pathname.split("/").filter(Boolean).at(-2) ?? "";
  if (!z.uuid().safeParse(id).success) fail("대화를 찾을 수 없습니다", 404);
  const b = await parseBody(req, z.strictObject({ action: z.enum(["pin", "unpin", "leave"]) }), "요청을 확인해주세요");
  const { error } = await c.db.rpc("direct_thread_pref", { p_thread: id, p_action: b.action });
  if (error?.code === "42501") fail("대화를 찾을 수 없습니다", 404);
  if (error) failDatabase(error, "대화 설정을 저장하지 못했습니다");
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
});
