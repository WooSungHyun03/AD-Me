import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, fail, parseBody, requireContext } from "@/lib/api";

const kind = z.enum(["brand", "collab"]);
const MAX_SAVED = 200;

/** Every account keeps a short list of advertisers and collaboration posts they are interested in (own rows only, enforced by RLS). */
export const GET = apiRoute("interests.get", async () => {
  const context = await requireContext();
  if (context.role !== "creator" && context.role !== "brand") return fail("로그인한 계정에서 이용할 수 있습니다", 403);
  const { data, error } = await context.db.from("creator_interests").select("kind,ref,label").order("created_at", { ascending: false }).limit(MAX_SAVED);
  if (error) return fail("관심 목록 기능을 준비 중입니다. 잠시 후 다시 시도해주세요", 503);
  return NextResponse.json({ items: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
});

export const POST = apiRoute("interests.post", async (request) => {
  const context = await requireContext();
  if (context.role !== "creator" && context.role !== "brand") return fail("로그인한 계정에서 이용할 수 있습니다", 403);
  const body = await parseBody(request, z.strictObject({ kind, ref: z.uuid(), label: z.string().trim().min(1).max(120) }), "관심 등록할 항목을 확인해주세요");
  const existing = await context.db.from("creator_interests").select("ref").eq("kind", body.kind).eq("ref", body.ref).maybeSingle();
  if (existing.error) return fail("관심 목록 기능을 준비 중입니다. 잠시 후 다시 시도해주세요", 503);
  if (existing.data) {
    const { error } = await context.db.from("creator_interests").delete().eq("kind", body.kind).eq("ref", body.ref);
    if (error) return fail("관심 해제에 실패했습니다", 500);
    return NextResponse.json({ saved: false });
  }
  const { error } = await context.db.from("creator_interests").insert({ owner_id: context.user.id, kind: body.kind, ref: body.ref, label: body.label });
  if (error) return fail(error.code === "42501" ? `관심 목록은 ${MAX_SAVED}개까지 담을 수 있어요` : "관심 등록에 실패했습니다", error.code === "42501" ? 409 : 500);
  return NextResponse.json({ saved: true }, { status: 201 });
});
