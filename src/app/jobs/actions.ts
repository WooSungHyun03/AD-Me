"use server";
import { myAdvertiser } from "@/lib/advertiser";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { context } from "@/lib/api";
import { campaignSchema } from "@/lib/schemas";

function message(error: { message: string; code: string }) {
  if (error.message === "ADVERTISER_PROFILE_REQUIRED")
    return "캠페인을 공개하려면 먼저 광고주 정보를 등록해주세요";
  if (error.code === "PT409" && error.message === "RECRUITMENT_NOT_OPEN")
    return "현재 모집 기간 또는 모집 인원을 확인해주세요";
  if (error.message === "MARKETPLACE_CREDIT_REQUIRED")
    return "이번 30일의 무료 게시를 사용했습니다. 캠페인 등록권을 구매해주세요";
  if (error.code === "PT429")
    return "요청 횟수를 초과했습니다. 잠시 후 다시 시도해주세요";
  if (error.code === "42501")
    return "이 작업의 권한 또는 YouTube 소유권 인증을 확인해주세요";
  return "지금은 요청을 완료할 수 없습니다. 캠페인 상태 및 입력 내용을 확인해주세요";
}

export async function saveProduct(_: string, form: FormData) {
  const session = await context();
  if (session?.role !== "brand") return "브랜드 계정으로 로그인해주세요";
  const input = z
    .object({
      name: z.string().trim().min(2).max(100),
      description: z.string().trim().min(5).max(1200),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return "상품 이름과 설명을 확인해주세요";
  const { error } = await session.db.from("brand_products").insert(input.data);
  if (error) return message(error);
  revalidatePath("/brand/products");
  revalidatePath("/jobs/new");
  return "상품을 등록했습니다. 캠페인 작성을 이어가세요";
}

export async function saveJob(_: string, form: FormData) {
  const session = await context();
  if (session?.role !== "brand") return "브랜드 계정으로 로그인해주세요";
  if (!(await myAdvertiser(session.db)).registered)
    redirect("/settings/advertiser?required=campaign");
  const product = z.uuid().safeParse(form.get("productId"));
  const brief = campaignSchema.safeParse({
    ...Object.fromEntries(form),
    product: "등록 상품",
    status: "draft",
    platforms: ["youtube"],
    vibes: String(form.get("vibes") ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    budget_krw: Number(form.get("budget_krw")),
  });
  if (!product.success || !brief.success)
    return "필수 항목, 분야, 광고 형식, 예산을 확인해주세요";
  const { error, data } = await session.db.rpc("marketplace_create", {
    p_product: product.data,
    p_brief: brief.data,
  });
  if (error || !data)
    return error ? message(error) : "캠페인 초안을 저장하지 못했습니다";
  revalidatePath("/jobs");
  redirect("/jobs/" + data);
}

export async function jobAction(_: string, form: FormData) {
  const session = await context();
  if (!session) return "로그인해주세요";
  const data = z
    .object({
      action: z.enum(["publish", "close", "apply"]),
      job: z.uuid(),
      pitch: z.string().trim().max(2000).optional(),
    })
    .safeParse(Object.fromEntries(form));
  if (!data.success) return "입력 항목을 확인해주세요";
  const { error } = await session.db.rpc("marketplace_action", {
    p_action: data.data.action,
    p_campaign: data.data.job,
    p_pitch: data.data.pitch ?? "",
  });
  if (error?.message === "ADVERTISER_PROFILE_REQUIRED")
    redirect("/settings/advertiser?required=campaign");
  if (error) return message(error);
  revalidatePath("/jobs");
  revalidatePath("/jobs/" + data.data.job);
  if (data.data.action !== "close")
    redirect(`/jobs/${data.data.job}?completed=${data.data.action}`);
  return "캠페인을 마감했습니다";
}
