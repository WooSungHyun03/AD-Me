import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";
import { sql } from "../support/local-qa.mjs";
import { fillCampaignTerms } from "../support/campaign-terms-form";

test("canonical campaign draft and historical TEST posting keep product ownership, private drafts and authoritative prices", async ({
  page,
  baseURL,
  browser,
}) => {
  const a = await localAccount("brand", "marketplace-canonical"),
    name = "QA 광고 상품 " + randomUUID().slice(0, 8);
  try {
    await installSession(page, baseURL!, await localSession(a));
    await page.goto("/brand/products");
    await page.getByLabel("상품 이름").fill(name);
    await page
      .getByLabel("상품 설명")
      .fill("격리 QA에서 등록한 가상 광고 상품입니다");
    await page.getByRole("button", { name: "상품 등록", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "상품을 등록했습니다" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "캠페인 초안 만들기" }).click();
    await expect(page).toHaveURL(/\/campaigns\/new$/);
    await expect(page.locator(`datalist option[value="${name}"]`)).toHaveCount(
      1,
    );
    await page.getByLabel("캠페인 이름", { exact: true }).fill(name + " 모집");
    await page.getByLabel("상품·서비스", { exact: true }).fill(name);
    await page.getByLabel("총 예산 (원)", { exact: true }).fill("100000");
    await page.getByLabel("타깃 고객", { exact: true }).fill("20대 성인");
    await page
      .getByLabel("광고 목적", { exact: true })
      .fill("제품을 소개하는 리뷰 영상");
    await fillCampaignTerms(page);
    await page.getByRole("button", { name: "캠페인 저장" }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}$/);
    const canonical = new URL(page.url()).pathname;
    const product = sql(
        `select id from public.brand_products where owner_id='${a.id}'`,
      ),
      brief = JSON.parse(
        sql(
          `select brief from public.campaigns where owner_id='${a.id}' limit 1`,
        ),
      );
    // Retained marketplace records still obey their original publishing/credit contract.
    const session = await localSession(a),
      old = await session.db.rpc("marketplace_create", {
        p_product: product,
        p_brief: brief,
      });
    expect(old.error).toBeNull();
    // Use up the monthly free publication and drop the fixture pass.
    sql(
      `delete from public.entitlements where owner_id='${a.id}';delete from public.orders where owner_id='${a.id}';insert into adme_release.free_service_uses(owner_id,sku,action_key) values('${a.id}','job_post','earlier-campaign') on conflict do nothing;`,
    );
    await page.goto("/jobs/" + old.data);
    await page.getByRole("button", { name: "캠페인 공개", exact: true }).click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "캠페인 등록권을 구매해주세요" }),
    ).toBeVisible();
    const [first, second] = await Promise.all(
      [1, 2].map(() =>
        page.request.post("/api/billing/orders", {
          data: { sku: "job_post", amount: 1 },
        }),
      ),
    );
    expect(first.status()).toBe(200);
    expect(second.status()).toBe(200);
    const order = await first.json();
    expect(order.amount).toBe(5000);
    expect((await second.json()).id).toBe(order.id);
    const other = await browser.newContext({
      baseURL,
      ignoreHTTPSErrors: true,
    });
    try {
      const anon = await other.newPage();
      for (const path of [canonical, "/jobs/" + old.data]) {
        await anon.goto(path);
        await expect(
          anon.getByRole("heading", {
            name: "찾으시는 페이지가 없습니다",
            exact: true,
          }),
        ).toBeVisible();
      }
    } finally {
      await other.close();
    }
  } finally {
    sql(
      `delete from public.campaigns where owner_id='${a.id}';delete from public.brand_products where owner_id='${a.id}';delete from public.entitlements where owner_id='${a.id}';delete from public.orders where owner_id='${a.id}';`,
    );
    await a.admin.auth.admin.deleteUser(a.id);
  }
});
