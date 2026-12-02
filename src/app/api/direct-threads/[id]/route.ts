import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  apiRoute,
  fail,
  failDatabase,
  parseBody,
  requireContext,
} from "@/lib/api";
const threadId = (req: Request) =>
  new URL(req.url).pathname.split("/").filter(Boolean).at(-1) ?? "";
export const GET = apiRoute("direct-threads.room.get", async (req) => {
  const c = await requireContext(),
    id = threadId(req);
  if (!z.uuid().safeParse(id).success) fail("대화를 찾을 수 없습니다", 404);
  const { data, error } = await c.db.rpc("direct_thread_page", {
    p_thread: id,
  });
  if (error?.code === "42501") fail("대화를 찾을 수 없습니다", 404);
  if (error) failDatabase(error, "대화를 불러오지 못했습니다");
  const messageIds = Array.isArray(data?.items) ? data.items.map((x: {id:string}) => x.id) : [];
  const files = messageIds.length ? await c.db.from("conversation_files").select("id,message_id,original_name,mime,size_bytes").in("message_id", messageIds) : { data: [] };
  const items = (data?.items ?? []).map((item: {id:string}) => ({ ...item, attachments: (files.data ?? []).filter((f: {message_id:string}) => f.message_id === item.id).map((f: {id:string;original_name:string;mime:string;size_bytes:number}) => ({id:f.id,name:f.original_name,mime:f.mime,size:f.size_bytes,url:`/api/direct-threads/${id}/files/${f.id}`})) }));
  return NextResponse.json({ ...data, items }, { headers: { "Cache-Control": "no-store" } });
});
export const POST = apiRoute("direct-threads.room.post", async (req) => {
  const c = await requireContext(),
    id = threadId(req);
  if (!z.uuid().safeParse(id).success) fail("대화를 찾을 수 없습니다", 404);
  const b = await parseBody(
    req,
    z.strictObject({
      body: z.string().trim().max(3000).optional(),
      clientKey: z.uuid().optional(),
      attachmentIds: z.array(z.uuid()).max(5).default([]),
      replyTo: z.uuid().optional(),
    }),
    "메시지를 확인해주세요",
  );
  const body = b.body || (b.attachmentIds.length ? "파일을 첨부했습니다" : "");
  const { data, error } = b.replyTo
    ? await c.db.rpc("direct_message_reply", { p_thread: id, p_key: b.clientKey ?? randomUUID(), p_body: body, p_reply: b.replyTo })
    : await c.db.rpc("direct_message_send", { p_thread: id, p_key: b.clientKey ?? randomUUID(), p_body: body });
  if (error && /^(blocked|contact_restricted)$/.test(error.message))
    fail("이 상대와는 더 이상 연락할 수 없습니다", 403);
  if (error?.message === "rate_limited") fail("잠시 후 다시 보내주세요", 429);
  if (error?.code === "42501") fail("대화를 찾을 수 없습니다", 404);
  if (error) failDatabase(error, "메시지를 보내지 못했습니다");
  if (b.attachmentIds.length) {
    const attached = await c.db.rpc("direct_attach_files", { p_thread: id, p_message: data, p_files: b.attachmentIds });
    if (attached.error) failDatabase(attached.error, "파일을 메시지에 첨부하지 못했습니다");
  }
  return NextResponse.json(
    { id: data },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
});
