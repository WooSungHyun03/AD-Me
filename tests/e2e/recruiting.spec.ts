import { localTestEnv, sql } from "../support/local-qa.mjs";
// D043 UI: brand sets deadline/capacity, values persist, past deadline is refused by the server. Local Supabase only.
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { utcToKstInput } from "../../src/domains/campaigns/brief";
import { localAccount } from "../support/local-session";
const env = localTestEnv();
test.skip(
  !/^http:\/\/(127\.0\.0\.1|localhost):/.test(
    env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  ),
  "local Supabase only",
);
const moment = (days: number) =>
  utcToKstInput(new Date(Date.now() + days * 86_400_000).toISOString());

test("brand sets recruiting deadline and capacity; past deadline is refused", async ({
  page,
}) => {
  const brand = await localAccount("brand", "recruiting-window");
  let campaignId: string | undefined;
  try {
    await page.goto("/login");
    await page.getByLabel("이메일", { exact: true }).fill(brand.email);
    await page
      .getByLabel("비밀번호", { exact: true })
      .fill(brand.password);
    await page.getByRole("button", { name: "로그인", exact: true }).click();
    await expect(page).toHaveURL(/dashboard/);
    const deadline = moment(3);
    const title = `QA 모집 ${randomUUID().slice(0, 6)}`;
    await page.goto("/campaigns/new");
    await page.getByLabel("캠페인 이름", { exact: true }).fill(title);
    await page.getByLabel("상품·서비스", { exact: true }).fill("모집 검증");
    await page.getByLabel("타깃 고객", { exact: true }).fill("20대~30대");
    await page.getByLabel("광고 목적", { exact: true }).fill("모집 규칙 검증");
    await page.getByLabel("공개 상태").selectOption("published");
    await page.getByLabel("모집 시작 (KST)").fill(moment(-1));
    await page.getByLabel("모집 종료 (KST)").fill(moment(4));
    await page.getByLabel("제작 시작 (KST)").fill(moment(5));
    await page.getByLabel("제작 종료 (KST)").fill(moment(6));
    await page.getByLabel("게시 시작 (KST)").fill(moment(7));
    await page.getByLabel("게시 종료 (KST)").fill(moment(8));
    await page.getByLabel("산출물 1 사용권").fill("유튜브 캠페인 30일");
    await page.getByLabel("모집 마감 일시 (선택, KST)").fill(deadline);
    await page.getByLabel("선정 인원 (선택, 1~100)").fill("2");
    await page.getByRole("button", { name: "캠페인 저장" }).click();
    await expect(page).toHaveURL(/campaigns\/[a-f0-9-]{36}/);
    const id = page.url().split("/").pop()!;
    campaignId = id;
    await expect(page.getByText("0/2명")).toBeVisible();

    await page.goto("/campaigns?q=" + encodeURIComponent(title));
    await expect(page).toHaveURL(/\/jobs\?q=/);
    await expect(
      page
        .locator(".campaign-gallery-card")
        .filter({ has: page.getByRole("heading", { name: title, exact: true }) }),
    ).toContainText("선정 2명");

    await page.goto(`/campaigns/${id}/edit`);
    await expect(page.getByLabel("선정 인원 (선택, 1~100)")).toHaveValue("2");
    await expect(page.getByLabel("모집 마감 일시 (선택, KST)")).toHaveValue(
      deadline,
    );
    await page.getByLabel("모집 마감 일시 (선택, KST)").fill(moment(-1));
    await page.getByRole("button", { name: "캠페인 저장" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("현재 시각 이후");

    await page.getByLabel("모집 마감 일시 (선택, KST)").fill("");
    await page.getByLabel("공개 상태").selectOption("closed");
    await page.getByRole("button", { name: "캠페인 저장" }).click();
    await expect(page).toHaveURL(new RegExp(`campaigns/${id}$`));
    await expect(page.getByText("모집이 마감되었습니다").first()).toBeVisible();
  } finally {
    if (campaignId) sql(`delete from public.campaigns where id='${campaignId}'`);
    await brand.admin.auth.admin.deleteUser(brand.id);
  }
});
