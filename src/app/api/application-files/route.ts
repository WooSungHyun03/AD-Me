import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { compatibleApiRoute, context, fail, safeOrigin } from "@/lib/api";
import { BUCKET, MAX_BYTES, inspectFile, safeName, storageAdmin } from "@/lib/uploads";
import { jobsSchema } from "@/app/jobs/model";

async function post(req: Request) {
  if (!safeOrigin(req)) return fail("허용되지 않은 요청입니다", 403);
  const c = await context();
  if (!c) return fail("로그인이 필요합니다", 401);
  if (c.role !== "creator") return fail("크리에이터 계정만 지원 파일을 올릴 수 있습니다", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024) return fail("파일은 5MB 이하만 올릴 수 있습니다", 413);
  const form = await req.formData().catch(() => null), file = form?.get("file");
  const campaignId = form?.get("campaignId");
  if (!(file instanceof File) || typeof campaignId !== "string") return fail("파일과 캠페인을 확인해주세요");
  const campaign = await c.db.rpc("marketplace_board", { p_id: campaignId });
  const rows = jobsSchema.safeParse(campaign.data);
  if (!rows.success || !rows.data.some((row) => row.id === campaignId)) return fail("캠페인을 찾을 수 없습니다", 404);
  const bytes = new Uint8Array(await file.arrayBuffer()), checked = inspectFile(bytes, file.name, file.type);
  if ("error" in checked) return fail(checked.error === "too_large" ? "파일은 5MB 이하만 올릴 수 있습니다" : "PNG·JPG·WEBP·PDF 파일만 올릴 수 있습니다", checked.error === "too_large" ? 413 : 415);
  const admin = storageAdmin(); if (!admin) return fail("파일 업로드가 아직 설정되지 않았습니다", 503);
  const { count } = await c.db.from("application_files").select("id", { count: "exact", head: true }).eq("uploader_id", c.user.id).eq("campaign_id", campaignId);
  if ((count ?? 0) >= 5) return fail("지원서에는 파일을 5개까지 첨부할 수 있습니다", 409);
  const id = randomUUID(), path = `applications/${campaignId}/${c.user.id}/${id}.${checked.ext}`;
  const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: checked.mime, upsert: false });
  if (up.error) return fail("파일을 저장하지 못했습니다", 500);
  const ins = await admin.from("application_files").insert({ id, uploader_id: c.user.id, campaign_id: campaignId, path, mime: checked.mime, size_bytes: bytes.length, original_name: safeName(file.name) });
  if (ins.error) { await admin.storage.from(BUCKET).remove([path]); return fail("파일을 저장하지 못했습니다", 500); }
  return NextResponse.json({ id, name: safeName(file.name), mime: checked.mime, size: bytes.length }, { status: 201 });
}
export const POST = compatibleApiRoute("application-files.post", post, { maxBodyBytes: MAX_BYTES + 64 * 1024 });
