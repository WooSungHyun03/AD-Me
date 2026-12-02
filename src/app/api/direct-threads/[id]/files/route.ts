import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { compatibleApiRoute, context, fail, safeOrigin } from "@/lib/api";
import { BUCKET, MAX_BYTES, inspectFile, safeName, storageAdmin } from "@/lib/uploads";
async function post(req: Request, ctx: RouteContext<"/api/direct-threads/[id]/files">) {
  if (!safeOrigin(req)) return fail("허용되지 않은 요청입니다", 403);
  const c = await context(); if (!c) return fail("로그인이 필요합니다", 401);
  const threadId = z.uuid().safeParse((await ctx.params).id); if (!threadId.success) return fail("대화를 찾을 수 없습니다", 404);
  const page = await c.db.rpc("direct_thread_page", { p_thread: threadId.data });
  if (page.error || !page.data) return fail("대화를 찾을 수 없습니다", 404);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024) return fail("파일은 5MB 이하만 올릴 수 있습니다", 413);
  const form = await req.formData().catch(() => null), file = form?.get("file");
  if (!(file instanceof File)) return fail("파일을 선택해주세요");
  const bytes = new Uint8Array(await file.arrayBuffer()), checked = inspectFile(bytes, file.name, file.type);
  if ("error" in checked) return fail(checked.error === "too_large" ? "파일은 5MB 이하만 올릴 수 있습니다" : "PNG·JPG·WEBP·PDF 파일만 올릴 수 있습니다", checked.error === "too_large" ? 413 : 415);
  const admin = storageAdmin(); if (!admin) return fail("파일 업로드가 아직 설정되지 않았습니다", 503);
  // Row-level security hides files that are not attached yet, so the counts use the service client.
  const day = new Date(Date.now() - 86400000).toISOString();
  const stale = await admin.from("conversation_files").select("id,path").eq("uploader_id", c.user.id).is("message_id", null).lt("created_at", day).limit(50);
  if (stale.data?.length) {
    await admin.storage.from(BUCKET).remove(stale.data.map((row) => row.path));
    await admin.from("conversation_files").delete().in("id", stale.data.map((row) => row.id));
  }
  const pending = await admin.from("conversation_files").select("id", { count: "exact", head: true }).eq("uploader_id", c.user.id).eq("thread_id", threadId.data).is("message_id", null);
  if ((pending.count ?? 0) >= 5) return fail("메시지에는 파일을 5개까지 첨부할 수 있습니다", 409);
  const hourly = await admin.from("conversation_files").select("id", { count: "exact", head: true }).eq("uploader_id", c.user.id).gte("created_at", new Date(Date.now() - 3600000).toISOString());
  if ((hourly.count ?? 0) >= 40) return fail("잠시 후 다시 올려주세요", 429);
  const id = randomUUID(), path = `messages/${threadId.data}/${c.user.id}/${id}.${checked.ext}`;
  const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: checked.mime, upsert: false });
  if (up.error) return fail("파일을 저장하지 못했습니다", 500);
  const ins = await admin.from("conversation_files").insert({ id, uploader_id: c.user.id, thread_id: threadId.data, path, mime: checked.mime, size_bytes: bytes.length, original_name: safeName(file.name) });
  if (ins.error) { await admin.storage.from(BUCKET).remove([path]); return fail("파일을 저장하지 못했습니다", 500); }
  return NextResponse.json({ id, name: safeName(file.name), mime: checked.mime, size: bytes.length }, { status: 201 });
}
export const POST = compatibleApiRoute("direct-thread-files.post", post, { maxBodyBytes: MAX_BYTES + 64 * 1024 });
