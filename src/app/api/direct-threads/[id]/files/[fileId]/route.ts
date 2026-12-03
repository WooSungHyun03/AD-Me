import { NextResponse } from "next/server";
import { z } from "zod";
import { compatibleApiRoute, context, fail, safeOrigin } from "@/lib/api";
import { BUCKET, storageAdmin } from "@/lib/uploads";
async function get(req: Request, ctx: RouteContext<"/api/direct-threads/[id]/files/[fileId]">) {
  if (!safeOrigin(req)) return fail("허용되지 않은 요청입니다", 403);
  const c = await context(); if (!c) return fail("로그인이 필요합니다", 401);
  const { id: thread, fileId: rawFile } = await ctx.params;
  const threadId = z.uuid().safeParse(thread), fileId = z.uuid().safeParse(rawFile);
  if (!threadId.success || !fileId.success) return fail("파일을 찾을 수 없습니다", 404);
  const { data: row } = await c.db.from("conversation_files").select("path,original_name,mime").eq("id", fileId.data).eq("thread_id", threadId.data).maybeSingle();
  if (!row) return fail("파일을 찾을 수 없습니다", 404);
  const admin = storageAdmin(); if (!admin) return fail("파일을 열 수 없습니다", 503);
  const { data, error } = await admin.storage.from(BUCKET).download(row.path);
  if (error || !data) return fail("파일을 찾을 수 없습니다", 404);
  return new NextResponse(await data.arrayBuffer(), { headers: { "content-type": row.mime, "content-disposition": `${row.mime.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.original_name)}`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
export const GET = compatibleApiRoute("direct-thread-files.get", get);
