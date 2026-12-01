import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";
import { sql } from "../support/local-qa.mjs";
test("campaign and advertiser search preserve filters through server pagination and public detail", async ({
  page,
}, info) => {
  const a = await localAccount("brand", "directory-ui"),
    tag = "가상QA" + randomUUID().slice(0, 8);
  try {
    sql(
      `insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published)values('${a.id}','${tag} 브랜드','테크','독립 검색 검증용 가상 광고주입니다',true) on conflict(owner_id) do update set brand_name=excluded.brand_name,industry=excluded.industry,introduction=excluded.introduction,published=excluded.published;insert into public.campaigns(owner_id,brief,status,is_demo)select '${a.id}',brief||jsonb_build_object('title','${tag} 캠페인 '||n,'product','${tag} 키보드','category','테크','budget_krw',200000),'published',false from generate_series(1,15)n cross join lateral(select brief from public.campaigns limit 1)c;`,
    );
    await page.goto("/jobs");
    await page.getByLabel("캠페인 검색", { exact: true }).fill(tag);
    await page.getByRole("button", { name: "검색", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("15개 캠페인");
    await expect(page.locator(".campaign-gallery-card")).toHaveCount(12);
    await page.getByRole("link", { name: "다음 캠페인", exact: true }).click();
    await expect(page.locator(".campaign-gallery-card")).toHaveCount(3);
    await expect(page.getByLabel("캠페인 검색", { exact: true })).toHaveValue(
      tag,
    );
    await page.getByLabel("최소 예산 (원)", { exact: true }).fill("300000");
    await page.getByRole("button", { name: "검색", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "조건에 맞는 캠페인이 없습니다" }),
    ).toBeVisible();
    await page.goto("/brands");
    await page.getByLabel("광고주 검색", { exact: true }).fill(tag + " 키보드");
    await page.getByRole("button", { name: "검색", exact: true }).click();
    await expect(page.locator(".brand-directory-card")).toHaveCount(1);
    await page.getByRole("link", { name: "광고주 상세 보기" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      tag + " 브랜드",
    );
    await expect(
      page.getByText(tag + " 키보드", { exact: true }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path:
        "output/reconstruction-20261130/after-brand-" +
        info.project.name +
        ".png",
      fullPage: true,
    });
    expect(
      (await page.request.get("/api/campaigns/search?sort=invalid")).status(),
    ).toBe(422);
    expect((await page.request.get("/api/brands?q=a&q=b")).status()).toBe(422);
  } finally {
    sql(
      `delete from public.campaigns where owner_id='${a.id}';delete from public.brand_profiles where owner_id='${a.id}';`,
    );
    await a.admin.auth.admin.deleteUser(a.id);
  }
});
test("legacy campaign creation entry redirects to the canonical form while retaining creator context", async ({
  page,
  baseURL,
}) => {
  const a = await localAccount("brand", "canonical-create");
  try {
    await installSession(page, baseURL!, await localSession(a));
    const creator = "user-" + randomUUID();
    await page.goto("/jobs/new?creator=" + creator);
    await expect(page).toHaveURL(
      new RegExp("/campaigns/new\\?creator=" + creator + "$"),
    );
    await expect(page.getByLabel("캠페인 이름", { exact: true })).toBeVisible();
  } finally {
    await a.admin.auth.admin.deleteUser(a.id);
  }
});
