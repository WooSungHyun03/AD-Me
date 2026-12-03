import { NextResponse } from "next/server";
import { z } from "zod";
import {
  apiRoute,
  fail,
  failDatabase,
  parseBody,
  requireContext,
} from "@/lib/api";
import { categories } from "@/lib/catalog";
import { postingDetailsSchema } from "@/lib/posting-details";
const idOf = (r: Request) =>
  new URL(r.url).pathname.split("/").filter(Boolean).at(-1) ?? "";
export const PATCH = apiRoute("collabs.patch", async (req) => {
  const c = await requireContext(),
    id = idOf(req);
  if (!z.uuid().safeParse(id).success) fail("모집을 찾을 수 없습니다", 404);
  const b = await parseBody(
    req,
    z.strictObject({
      title: z.string().trim().min(1).max(80).optional(),
      description: z.string().trim().min(1).max(2000).optional(),
      format: z.string().trim().min(1).max(80).optional(),
      categories: z
        .array(z.enum(categories as [string, ...string[]]))
        .min(1)
        .max(3)
        .optional(),
      recruit_until: z.iso.date().optional(),
      status: z.enum(["open", "closed"]).optional(),
      details: postingDetailsSchema.optional(),
    }),
    "수정 항목을 확인해주세요",
  );
  if (!Object.keys(b).length) fail("수정 항목을 입력해주세요", 422);
  const { data, error } = await c.db
    .from("creator_collabs")
    .update({ ...b, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) failDatabase(error, "모집을 수정하지 못했습니다");
  if (!data) fail("모집을 찾을 수 없습니다", 404);
  return NextResponse.json({ ok: true });
});
export const DELETE = apiRoute("collabs.delete", async (req) => {
  const c = await requireContext(),
    id = idOf(req);
  if (!z.uuid().safeParse(id).success) fail("모집을 찾을 수 없습니다", 404);
  const { data, error } = await c.db
    .from("creator_collabs")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) failDatabase(error, "모집을 삭제하지 못했습니다");
  if (!data) fail("모집을 찾을 수 없습니다", 404);
  return NextResponse.json({ ok: true });
});
