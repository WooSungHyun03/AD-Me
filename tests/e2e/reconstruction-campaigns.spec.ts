import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";
import { ensureVerifiedChannel, sql } from "../support/local-qa.mjs";

test("eight distinct campaign concepts have complete honest public details and private persisted demo applications", async ({
  page,
  baseURL,
}, info) => {
  const owners: Awaited<ReturnType<typeof localAccount>>[] = [],
    tag = randomUUID();
  const applicant = await localAccount("creator", "showcase-applicant");
  ensureVerifiedChannel(applicant.id);
  try {
    for (let n = 0; n < 8; n++) {
      const a = await localAccount("brand", "showcase-publisher");
      owners.push(a);
      await a.admin.auth.admin.updateUserById(a.id, {
        app_metadata: { adme_public_example: true },
      });
      sql(
        `insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published)values('${a.id}','가상 QA 시연 브랜드 ${n}','시연','독립 검증용 가상 브랜드입니다',true) on conflict(owner_id) do update set brand_name=excluded.brand_name,industry=excluded.industry,introduction=excluded.introduction,published=excluded.published;insert into public.brand_products(owner_id,name,description)values('${a.id}','가상 시연 상품','격리 QA 전용 상품입니다');insert into public.campaigns(owner_id,seed_id,brief,status,is_demo)select '${a.id}','public-example-${tag}-${n}',brief,'closed',true from public.campaigns limit 1;insert into adme_ops.job_posts(campaign_id,product_id)select c.id,p.id from public.campaigns c join public.brand_products p on p.owner_id=c.owner_id where c.owner_id='${a.id}';`,
      );
    }
    expect(sql("select adme_ops.seed_campaign_showcases()")).toBe("8");
    await page.goto("/jobs");
    const cards = page.locator(".campaign-gallery-card");
    // Curated showcases are open recruitment until their December deadline.
    const showcaseTitles = sql(
      "select string_agg(brief->>'title', '|') from adme_ops.campaign_showcases",
    ).split("|");
    const examples = cards.filter({ hasText: new RegExp(showcaseTitles.join("|").replace(/\+/g, "\\+")) });
    // CI also contains independent published campaign fixtures. Assert this
    // showcase subset, not the total marketplace count.
    await expect(examples).toHaveCount(8);
    await expect(examples.filter({ hasText: "모집 중" })).toHaveCount(8);
    await expect(
      page.getByText("CAMPAIGN DIRECTORY", { exact: true }),
    ).toBeVisible();
    await expect(examples.filter({ hasText: /기획 예시|시연|가상 광고/ })).toHaveCount(0);
    await expect(examples.first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(new Set(await examples.locator(".campaign-card-title").allTextContents()).size).toBe(8);
    expect(
      new Set(
        await examples
          .locator("img")
          .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("src"))),
      ).size,
    ).toBe(8);
    await page.screenshot({
      path:
        "output/reconstruction-20261130/after-campaigns-" +
        info.project.name +
        ".png",
      fullPage: true,
    });
    await examples
      .first()
      .getByRole("link", { name: "상세 보기", exact: true })
      .click();
    for (const name of [
      "상품 소개",
      "광고 목적과 모집 대상",
      "지원 조건",
      "콘텐츠 제작 가이드",
      "필수 산출물",
      "모집 및 협업 일정",
      "지원 방법",
      "광고주 정보",
    ])
      await expect(
        page.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "캠페인 모집 조건" }),
    ).toContainText("모집 중");
    await expect(
      page.getByRole("link", { name: "로그인하고 지원하기" }),
    ).toBeVisible();
    const publicPath = new URL(page.url()).pathname;
    await page.screenshot({
      path:
        "output/reconstruction-20261130/after-campaign-detail-" +
        info.project.name +
        ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await installSession(page, baseURL!, await localSession(applicant));
    await page.goto(publicPath);
    await expect(page).toHaveURL(/dashboard\/activity\//);
    await page
      .getByLabel("지원 메시지", { exact: true })
      .fill("본인 계정에만 저장하는 가상의 기획 제안입니다");
    await page
      .getByRole("button", { name: "지원서 제출", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("지원 완료");
    await page.reload();
    await expect(page.getByLabel("지원 메시지", { exact: true })).toHaveValue(
      "본인 계정에만 저장하는 가상의 기획 제안입니다",
    );
    await page.getByRole("button", { name: "지원 취소", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "지원서 제출", exact: true }),
    ).toBeVisible();
    expect(
      sql(
        `select count(*)from public.private_campaign_applications where owner_id='${applicant.id}' and status='cancelled'`,
      ),
    ).toBe("1");
  } finally {
    for (const a of owners) {
      sql(
        `delete from public.campaigns where owner_id='${a.id}';delete from public.brand_products where owner_id='${a.id}';delete from public.brand_profiles where owner_id='${a.id}';`,
      );
      await a.admin.auth.admin.deleteUser(a.id);
    }
    await applicant.admin.auth.admin.deleteUser(applicant.id);
  }
});
