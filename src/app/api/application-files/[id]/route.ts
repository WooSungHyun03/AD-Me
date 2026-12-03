import { NextResponse } from "next/server";
import { z } from "zod";
import { compatibleApiRoute, context, fail, safeOrigin } from "@/lib/api";
import { BUCKET, storageAdmin } from "@/lib/uploads";
async function get(req: Request, ctx: RouteContext<"/api/application-files/[id]">) {
  if (!safeOrigin(req)) return fail("허용되지 않은 요청입니다", 403);
  const c = await context(); if (!c) return fail("로그인이 필요합니다", 401);
  const id = z.uuid().safeParse((await ctx.params).id); if (!id.success) return fail("파일을 찾을 수 없습니다", 404);
  const { data: row } = await c.db.from("application_files").select("path,original_name,mime").eq("id", id.data).maybeSingle();
  if (!row) return fail("파일을 찾을 수 없습니다", 404);
  const admin = storageAdmin(); if (!admin) return fail("파일을 열 수 없습니다", 503);
  const { data, error } = await admin.storage.from(BUCKET).download(row.path);
  if (error || !data) return fail("파일을 찾을 수 없습니다", 404);
  return new NextResponse(await data.arrayBuffer(), { headers: { "content-type": row.mime, "content-disposition": `${row.mime.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.original_name)}`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
export const GET = compatibleApiRoute("application-files.get", get);
