import { NextResponse } from "next/server";
import { apiRoute, fail, failDatabase, parseBody, requireContext } from "@/lib/api";
import { companyDetailsSchema } from "@/lib/company-info";

// Saves the signed-in advertiser's company information (the row is limited to its owner by RLS).
export const PUT = apiRoute("brands.company.put", async (req) => {
  const c = await requireContext();
  if (c.role !== "brand") fail("광고주 계정에서 이용할 수 있습니다", 403);
  const details = await parseBody(req, companyDetailsSchema, "기업 정보 항목을 확인해주세요");
  const account = await c.db.rpc("my_brand_account");
  const id = (account.data as { id?: string } | null)?.id;
  if (!id) fail("먼저 광고주 정보를 등록해주세요", 409);
  const { data, error } = await c.db.from("brand_profiles").update({ details }).eq("id", id).select("id").maybeSingle();
  if (error) failDatabase(error, "기업 정보를 저장하지 못했습니다");
  if (!data) fail("광고주 정보를 찾을 수 없습니다", 404);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
});
