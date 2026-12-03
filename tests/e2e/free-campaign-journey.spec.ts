import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

import { localAccount } from "../support/local-session";
import {
  localRuntime,
  sql,
  ensureCreatorProfile,
  dropCreatorProfile,
  localAccounts,
} from "../support/local-qa.mjs";
import { utcToKstInput } from "../../src/domains/campaigns/brief";
import { fillCampaignTerms } from "../support/campaign-terms-form";

test.skip(
  process.env.ADME_FREE_CAMPAIGN_QA !== "1",
  "Requires a disposable DB, free mode, and a verified synthetic YouTube creator",
);

async function login(page: Page, account: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("이메일", { exact: true }).fill(account.email);
  await page.getByLabel("비밀번호", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test("free YouTube campaign from draft to private two-role conversation", async ({
  page: brand,
  browser,
  baseURL,
}, testInfo) => {
  expect(new URL(baseURL!).hostname).toMatch(/^(127\.0\.0\.1|localhost)$/);
  localRuntime();
  expect(sql("select enabled from adme_release.billing_boundary")).toBe("f");
  const brandAccount = await localAccount("brand", "free-campaign-ui");
  const creatorAccount = await localAccount("creator", "free-campaign-ui");
  const { other } = localAccounts();
  const own = ensureCreatorProfile(creatorAccount.id);
  sql(
    `update public.creators set claim_status='verified',published=true where id='${own.id}' and owner_id='${creatorAccount.id}';`,
  );
  const creatorContext = await browser.newContext({
    baseURL,
    ignoreHTTPSErrors: true,
    viewport: testInfo.project.use.viewport,
  });
  const thirdPartyContext = await browser.newContext({
    baseURL,
    ignoreHTTPSErrors: true,
  });
  try {
    const creator = await creatorContext.newPage();
    const thirdParty = await thirdPartyContext.newPage();
    const slug = randomUUID().slice(0, 8);
    const product = `QA 협업 상품 ${slug}`;
    const title = `QA 협업 캠페인 ${slug}`;
    const application = `공식 채널에서 캠페인 ${slug} 제품을 리뷰하겠습니다`;

    await login(brand, brandAccount);
    await brand.goto("/brand/products");
    await brand.getByLabel("상품 이름").fill(product);
    await brand
      .getByLabel("상품 설명")
      .fill("격리 브라우저에서 제품 협업을 검증합니다");
    await brand.getByRole("button", { name: "상품 등록", exact: true }).click();
    await expect(brand.getByText("상품을 등록했습니다")).toBeVisible();
    await brand.getByRole("link", { name: "캠페인 초안 만들기" }).click();
    await expect(
      brand.locator("#registered-campaign-products option"),
    ).toHaveAttribute("value", product);
    await brand.getByLabel("상품·서비스", { exact: true }).fill(product);
    await brand.getByLabel("캠페인 이름", { exact: true }).fill(title);
    await brand.getByLabel("총 예산 (원)", { exact: true }).fill("100000");
    await brand
      .getByLabel("광고 목적", { exact: true })
      .fill("제품을 소개하는 리뷰 영상");
    await brand.getByLabel("타깃 고객", { exact: true }).fill("20대 성인");
    await fillCampaignTerms(brand);
    for (const [label, days] of [
      ["모집 시작 (KST)", -1],
      ["모집 종료 (KST)", 3],
      ["제작 시작 (KST)", 4],
      ["제작 종료 (KST)", 5],
      ["게시 시작 (KST)", 6],
      ["게시 종료 (KST)", 7],
    ] as const)
      await brand
        .getByLabel(label, { exact: true })
        .fill(
          utcToKstInput(new Date(Date.now() + days * 86400000).toISOString()),
        );
    await brand.getByLabel("공개 상태", { exact: true }).selectOption("draft");
    await brand.getByRole("button", { name: "캠페인 저장" }).click();
    await expect(brand).toHaveURL(/\/campaigns\/[0-9a-f-]{36}$/);
    const campaignPath = new URL(brand.url()).pathname;

    await thirdParty.goto(campaignPath);
    await expect(
      thirdParty.getByRole("heading", { name: "찾으시는 페이지가 없습니다" }),
    ).toBeVisible();
    await brand.goto(campaignPath + "/edit");
    await brand
      .getByLabel("공개 상태", { exact: true })
      .selectOption("published");
    await brand
      .getByRole("button", { name: "캠페인 저장 →", exact: true })
      .click();
    await expect(brand).toHaveURL(new RegExp(campaignPath + "$"));

    await login(creator, creatorAccount);
    await creator.goto(campaignPath);
    await creator.getByLabel("지원 메시지").fill(application);
    await creator
      .getByRole("button", { name: "캠페인 지원", exact: true })
      .click();
    await expect(creator.getByRole("status")).toContainText("전송되었습니다");
    await creator.reload();
    const duplicate = await creator.request.post("/api/proposals", {
      data: {
        campaignId: campaignPath.split("/").pop(),
        creatorId: own.id,
        kind: "application",
        brief: application,
      },
    });
    expect(duplicate.status()).toBe(409);

    await brand.goto("/dashboard/proposals");
    const proposal = brand.locator("article").filter({ hasText: application });
    await expect(proposal).toHaveCount(1);
    await proposal.getByRole("button", { name: "수락", exact: true }).click();
    await expect(
      proposal.getByText("협업 진행", { exact: true }),
    ).toBeVisible();
    const messagesPath = await proposal
      .getByRole("link", { name: "메시지 열기" })
      .getAttribute("href");
    expect(messagesPath).toMatch(/^\/collaborations\/[\da-f-]+\/messages$/);
    await brand.goto(messagesPath!);
    await creator.goto(messagesPath!);
    await expect(
      creator.getByRole("heading", { name: title }).first(),
    ).toBeVisible();
    const message = `캠페인 일정과 검토 일자를 확인해주세요. ${slug}`;
    await brand.getByLabel("메시지", { exact: true }).fill(message);
    await brand.getByRole("button", { name: "보내기", exact: true }).click();
    await expect(brand.getByText(message, { exact: true })).toBeVisible();
    await expect(creator.getByText(message, { exact: true })).toBeVisible({
      timeout: 16000,
    });
    await creator.reload();
    await expect(creator.getByText(message, { exact: true })).toBeVisible();

    await login(thirdParty, other);
    await thirdParty.goto(messagesPath!);
    await expect(
      thirdParty.getByRole("heading", { name: "찾으시는 페이지가 없습니다" }),
    ).toBeVisible();
    await expect(thirdParty.getByText(message, { exact: true })).toHaveCount(0);
  } finally {
    await Promise.all([creatorContext.close(), thirdPartyContext.close()]);
    sql(
      `delete from public.messages where proposal_id in(select id from public.proposals where brand_id='${brandAccount.id}' and creator_user_id='${creatorAccount.id}');`,
    );
    dropCreatorProfile(own);
    await creatorAccount.admin.auth.admin.deleteUser(creatorAccount.id);
    await brandAccount.admin.auth.admin.deleteUser(brandAccount.id);
  }
});
