import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { localAccount, localSession, installSession } from "../support/local-session";
import { ensureAdvertiser, localTestEnv, sql } from "../support/local-qa.mjs";

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(localTestEnv().NEXT_PUBLIC_SUPABASE_URL ?? ""), "local Supabase only");

test("campaign creation directs unregistered advertisers to registration and refuses direct publish", async ({ browser, baseURL }) => {
  const account = await localAccount("brand", "campaign-advertiser-gate-ui");
  const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
  try {
    const page = await context.newPage();
    await installSession(page, baseURL!, await localSession(account));
    sql(`delete from public.brand_profiles where owner_id='${account.id}'`);
    await page.goto("/campaigns/new");
    await expect(page.getByRole("heading", { name: "캠페인을 작성하려면 광고주 등록이 필요합니다" })).toBeVisible();
    await expect(page.getByRole("link", { name: "광고주 등록하기" })).toHaveAttribute("href", "/settings/advertiser?required=campaign");
    const response = await page.request.post("/api/campaigns", { data: {
      title: "광고주 등록이 필요한 캠페인",
      product: "검증 상품",
      category: "뷰티",
      vibes: ["자연스러움"],
      format: "숏폼",
      platforms: ["youtube"],
      budget_krw: 100000,
      target_audience: "성인 시청자",
      goal: "캠페인 공개 제한 확인",
      status: "published",
    } });
    expect(response.status()).toBe(409);
    expect((await response.json()).error.message).toContain("광고주 정보를 등록");
    mkdirSync("output/dev-a-db/evidence", { recursive: true });
    await page.screenshot({ path: "output/dev-a-db/evidence/campaign-gate-desktop.png" });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.screenshot({ path: "output/dev-a-db/evidence/campaign-gate-360.png" });
    // A registered advertiser must reach the form, not the gate.
    ensureAdvertiser(account.id);
    await page.goto("/campaigns/new");
    await expect(page.getByLabel("캠페인 이름", { exact: true })).toBeVisible();
  } finally {
    await context.close();
    await account.admin.auth.admin.deleteUser(account.id);
  }
});
