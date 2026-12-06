import { channels } from "./support/youtube";
import { verifyAdminOtp } from "./support/admin";
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { fillCampaignTerms } from "../support/campaign-terms-form";
import { ensureVerifiedChannel, localAccounts, localRuntime, sql } from "../support/local-qa.mjs";
import { localAccount } from "../support/local-session";
const accounts = localAccounts() as Record<
  string,
  { email: string; password: string; id: string; totpSecret: string }
>;
async function login(
  page: Page,
  role: string,
  credentials: { email: string; password: string } = accounts[role],
) {
  await page.goto("/login");
  await page.getByLabel("이메일", { exact: true }).fill(credentials.email);
  await page.getByLabel("비밀번호", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
}
test("public discovery, filters, comparison, history, drafts and responsive layout", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "브랜드의 다음 장면",
  );
  await expect(page.locator('header img[alt="AD Me"]')).toBeVisible();
  await page.screenshot({
    path: `output/playwright/home-${info.project.name}.png`,
    fullPage: true,
  });
  await page.goto("/creators/registered");
  // D033: first server page only (24), the rest via keyset "더 보기".
  await expect(page.getByTestId("creator-card")).toHaveCount(24);
  await page.getByRole("button", { name: "다음 후보 더 불러오기" }).click();
  await expect(page.getByTestId("creator-card")).toHaveCount(48);
  const html = await page.content();
  expect(html).not.toMatch(/owner_id\\?":\\?"[0-9a-f]{8}-/); // no owner ids in RSC payload
  await page.getByLabel("크리에이터 검색").fill("서하린");
  await expect(page.getByTestId("creator-card")).toHaveCount(1);
  await page.getByLabel("크리에이터 검색").fill("결과없는이름");
  await expect(
    page.getByText("조건에 맞는 크리에이터가 없습니다"),
  ).toBeVisible();
  // CI provisions an isolated directory; hosted smoke tests use the real channel name.
  await page.goto("/creators");
  await expect(page.getByTestId("youtube-channel")).toHaveCount(10);
  await page
    .getByRole("searchbox", { name: "채널 이름" })
    .fill(channels[0].name);
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(page.getByTestId("youtube-channel")).toHaveCount(1);
  await page.getByTestId("youtube-channel").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    channels[0].name,
  );
  await expect(
    page.getByRole("heading", { name: "최근 공개 영상" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "YouTube 원본 채널 열기" }),
  ).toHaveAttribute("href", /youtube\.com\/channel\/UC/);
  // test_demo: the labeled fictional profile and its fictional ad history (free_beta hides demo rows).
  await page.goto("/creators/creator-001");
  await expect(
    page.getByRole("heading", { name: "과거 광고 이력" }),
  ).toBeVisible();
  await page.goto("/tools");
  await expect(page).toHaveURL(/\/creators$/);
  await page.goto("/pricing");
  await expect(
    page.getByRole("heading", { name: "AI 크리에이터 탐색권", exact: true }),
  ).toBeVisible();
  // This E2E runs in the isolated test_demo mode with its local TEST key.
  // The four checkout actions should be available there; production without a
  // provider key is covered separately and must not expose a dead checkout.
  await expect(
    page.getByRole("button", { name: "이용권 구매하기" }),
  ).toHaveCount(4);
  await expect(
    page.getByText("실제 금액은 청구되지 않습니다"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `output/playwright/pricing-${info.project.name}.png`,
    fullPage: true,
  });
});
test("two-role real DB golden path, permissions, persistence, delivery, billing validation", async ({
  page,
  browser,
}, info) => {
  localRuntime();
  const unique = randomUUID().slice(0, 8);
  const name = `검증크리에이터 ${unique}`;
  const creator = await browser.newContext();
  const cp = await creator.newPage();
  await login(cp, "creator");
  await cp.goto("/settings/creator");
  await cp.getByLabel("크리에이터 이름", { exact: true }).fill(name);
  await cp
    .getByLabel("소개", { exact: true })
    .fill("자연스러운 뷰티 콘텐츠를 만드는 QA 프로필");
  await cp.getByLabel("프로필 공개", { exact: true }).check();
  await cp.getByRole("button", { name: "프로필 저장", exact: true }).click();
  await expect(
    cp.getByRole("status").filter({ hasText: "프로필을 저장했습니다" }),
  ).toContainText("저장했습니다");
  // The local acceptance fixture models the state produced by the separate
  // ownership-verification workflow; it never mutates hosted creator data.
  sql(
    `update public.creators set claim_status='verified', published=true where id='user-${accounts.creator.id}' and owner_id='${accounts.creator.id}';`,
  );
  await cp.reload();
  await expect(cp.getByLabel("크리에이터 이름", { exact: true })).toHaveValue(
    name,
  );
  await login(page, "brand");
  await page.goto("/campaigns/new");
  await page
    .getByLabel("캠페인 이름", { exact: true })
    .fill(`QA 비건 토너 ${unique}`);
  await page.getByLabel("상품·서비스", { exact: true }).fill("비건 토너");
  await page.getByLabel("콘텐츠 분야", { exact: true }).selectOption("뷰티");
  await page.getByLabel("타깃 고객", { exact: true }).fill("20대~30대");
  await page.getByLabel("광고 목적", { exact: true }).fill("브랜드 인지도");
  await fillCampaignTerms(page); // D041/D043: schedule and usage rights are required
  await page.getByRole("button", { name: "캠페인 저장" }).click();
  await expect(page).toHaveURL(/campaigns\/[a-f0-9-]{36}/);
  const campaignId = page.url().split("/").pop()!;
  await expect(
    page.getByRole("heading", { name: "브랜드에 어울리는 발견" }),
  ).toBeVisible();
  await page.goto("/compare?ids=user-" + accounts.creator.id);
  await expect(page.getByRole("table")).toContainText(name);
  await page.goBack();
  await page
    .getByLabel("협업을 제안할 크리에이터")
    .selectOption({ label: name });
  await page
    .getByLabel("협업 제안 메시지")
    .fill("QA 검증용 비건 토너 협업을 제안합니다. 일정을 확인해주세요");
  await page.getByRole("button", { name: "협업 제안 전송" }).click();
  // Scoped: the page also has one status region per recommendation-rating form (D046).
  await expect(
    page.getByRole("status").filter({ hasText: "전송되었습니다" }),
  ).toBeVisible();
  await cp.goto("/dashboard/proposals");
  const deal = cp
    .locator("article")
    .filter({ hasText: "QA 검증용 비건 토너 협업을 제안합니다" })
    .first();
  await deal.getByRole("button", { name: "수락", exact: true }).click();
  await expect(deal.getByText("협업 진행", { exact: true })).toBeVisible();
  await page.goto("/dashboard/proposals");
  await expect(
    page.getByText("협업 진행", { exact: true }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("협업 진행", { exact: true }).first(),
  ).toBeVisible();
  await page.screenshot({
    path: `output/playwright/dashboard-${info.project.name}.png`,
    fullPage: true,
  });
  const anonymous = await browser.newContext();
  const ap = await anonymous.newPage();
  const denied = await ap.request.patch("/api/proposals", {
    data: { id: randomUUID(), action: "accepted" },
  });
  expect(denied.status()).toBe(401);
  await ap.goto(`/campaigns/${campaignId}`);
  await expect(
    ap.getByRole("heading", { name: "찾으시는 페이지가 없습니다" }),
  ).toBeVisible();
  await anonymous.close();
  const other = await browser.newContext();
  const op = await other.newPage();
  await login(op, "other");
  const forbidden = await op.request.patch("/api/campaigns", {
    data: {
      id: campaignId,
      brief: {
        title: "타인 수정",
        product: "토너",
        category: "뷰티",
        vibes: ["청아함"],
        format: "숏폼",
        platforms: ["instagram"],
        budget_krw: 100000,
        target_audience: "20대",
        goal: "인지도",
        status: "draft",
      },
    },
  });
  expect(forbidden.status()).toBe(403);
  await op.goto("/admin");
  await expect(
    op.getByRole("heading", { name: "관리자 권한이 필요합니다" }),
  ).toBeVisible();
  await other.close();
  expect(
    (
      await page.request.post("/api/billing/orders", {
        data: { sku: "brand_pro" },
      })
    ).status(),
  ).toBe(422);
  // Campaign posting is free; a sold brand pass exercises the TEST order/confirm path.
  const order = await page.request.post("/api/billing/orders", {
    data: { sku: "brand_ai" },
  });
  expect(order.status()).toBe(200);
  const o = await order.json();
  expect(o.amount).toBe(9900);
  const bad = await page.request.post("/api/billing/confirm", {
    data: { orderId: o.id, paymentKey: "fake", amount: 1 },
  });
  expect(bad.status()).toBe(409);
  const fake = await page.request.post("/api/billing/confirm", {
    data: { orderId: o.id, paymentKey: "fake", amount: 9900 },
  });
  // Keyless local stack: 503 "secret missing"; with a TEST key, Toss refuses the fake key (400). No pass either way.
  expect([400, 503]).toContain(fake.status());
  expect((await fake.json()).error.message).toMatch(
    /이용권은 부여되지 않았습니다|시크릿 키|승인 서버 응답을 확인하지 못했습니다/,
  );
  expect(
    sql(
      `select count(*) from public.entitlements where order_id='${o.id}' and owner_id='${accounts.brand.id}';`,
    ),
  ).toBe("0");
  const otherMode = await cp.request.post("/api/billing/orders", {
    data: { sku: "brand_ai" },
  });
  // One account has both modes, so any account may buy any sold pass (pending-sql 0024_any_account_can_buy).
  expect(otherMode.status()).toBe(200);
  // D051/D054: messages and versioned deliverables live on the collaboration pages.
  const pid = await deal.getAttribute("data-proposal-id");
  expect(pid).toMatch(/^[0-9a-f-]{36}$/);
  const liveBody = "QA 결과물 초안 " + unique;
  await cp.goto(`/collaborations/${pid}/deliverables`);
  await cp.getByLabel("결과물 설명", { exact: true }).fill(liveBody);
  await cp
    .getByLabel("결과물 HTTPS 링크")
    .fill("https://example.com/qa-deliverable");
  await cp.locator('input[name="confirmed"]').check();
  await cp.getByRole("button", { name: "새 제출본 저장" }).click();
  await expect(cp.getByTestId("active-submission")).toContainText("버전 1");
  await cp.getByRole("button", { name: "현재 버전 제출 완료" }).click();
  await expect(cp.getByText("검토 대기", { exact: true })).toBeVisible();
  await page.goto(`/collaborations/${pid}/deliverables`);
  await expect(page.getByTestId("active-submission")).toContainText(liveBody);
  await page
    .getByLabel("검토 의견·승인 근거")
    .fill("QA 결과물과 광고 표시를 확인하고 승인합니다");
  await page
    .getByLabel("현재 제출본의 광고 표시를 확인했습니다", { exact: true })
    .check();
  await page.getByRole("button", { name: "현재 버전 검토 승인" }).click();
  await expect(page.getByText("완료", { exact: true })).toBeVisible();
  await page.goto("/dashboard/proposals");
  await expect(
    page
      .locator(`article[data-proposal-id="${pid}"]`)
      .getByText("완료", { exact: true }),
  ).toBeVisible();
  await creator.close();
});

test("public application, shortlist persistence, account settings and administrator operations", async ({
  page,
  browser,
}) => {
  localRuntime();
  const brand = await localAccount("brand", "service-ui");
  const creator = await localAccount("creator", "service-ui");
  ensureVerifiedChannel(creator.id);
  const fixtureAccounts = { ...accounts, brand, creator };
  try {
    await login(page, "brand", brand);
    const unique = randomUUID().slice(0, 8);
    const brief = {
      title: `QA 공개 모집 ${unique}`,
      product: "QA 제품",
      category: "뷰티",
      vibes: ["자연스러움"],
      format: "숏폼",
      platforms: ["instagram"],
      budget_krw: 1000000,
      target_audience: "20대 QA",
      goal: "테스트",
      status: "published",
    };
    const made = await page.request.post("/api/campaigns", { data: brief });
    expect(made.status()).toBe(201);
    const { id } = await made.json();
    await page.goto(`/campaigns/${id}/edit`);
    await page.getByLabel("광고 목적", { exact: true }).fill("수정된 QA 목표");
    // Legacy briefs have no structured terms; D041 asks for usage rights before saving.
    const rights = page.getByLabel("산출물 1 사용권", { exact: true });
    if (await rights.count()) await rights.fill("브랜드 채널 3개월 2차 활용");
    await page.getByRole("button", { name: "캠페인 저장" }).click();
    await expect(
      page.getByText("수정된 QA 목표", { exact: true }),
    ).toBeVisible();
    const cc = await browser.newContext();
    const cp = await cc.newPage();
    await login(cp, "creator", creator);
    const creatorName = "QA 협업 후보 " + unique;
    await cp.goto("/settings/creator");
    await cp.getByLabel("크리에이터 이름", { exact: true }).fill(creatorName);
    await cp.getByLabel("프로필 공개", { exact: true }).check();
    await cp.getByRole("button", { name: "프로필 저장", exact: true }).click();
    await expect(
      cp.getByRole("status").filter({ hasText: "프로필을 저장했습니다" }),
    ).toBeVisible();
    // Acceptance is tested from the verified state set by the isolated local
    // claim fixture; the dedicated claims E2E verifies the real proof workflow.
    sql(
      `update public.creators set claim_status='verified', published=true where id='user-${fixtureAccounts.creator.id}' and owner_id='${fixtureAccounts.creator.id}';`,
    );
    expect(
      sql(
        `select count(*) from public.creators where id='user-${fixtureAccounts.creator.id}' and owner_id='${fixtureAccounts.creator.id}' and claim_status='verified' and published;`,
      ),
    ).toBe("1");
    await cp.goto(`/campaigns/${id}`);
    await cp
      .getByLabel("지원 메시지", { exact: true })
      .fill(`QA 지원 신청 ${unique} 테스트입니다`);
    await cp.getByRole("button", { name: "캠페인 지원", exact: true }).click();
    await expect(cp.getByRole("status")).toContainText("전송되었습니다");
    const proposalId = sql(
      `select id from public.proposals where campaign_id='${id}' and brief='QA 지원 신청 ${unique} 테스트입니다' order by created_at desc limit 1;`,
    );
    expect(proposalId).toMatch(/^[0-9a-f-]{36}$/);
    await page.goto("/dashboard/proposals");
    const deal = page
      .locator("article")
      .filter({ hasText: `QA 지원 신청 ${unique}` });
    const acceptedResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/proposals") &&
        response.request().method() === "PATCH",
    );
    await deal.getByRole("button", { name: "수락", exact: true }).click();
    const response = await acceptedResponse;
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ ok: true, data: "accepted" });
    expect(
      sql(`select status from public.proposals where id='${proposalId}'`),
    ).toBe("accepted");
    await page.reload();
    await expect(
      page
        .locator("article")
        .filter({ hasText: `QA 지원 신청 ${unique}` })
        .getByText("협업 진행", { exact: true }),
    ).toBeVisible();
    await page.goto("/creators/registered");
    // Search for the profile this test just published (its favourite button is asserted below).
    await page.getByLabel("크리에이터 검색").fill(creatorName);
    const save = page.getByRole("button", {
      name: creatorName + " 즐겨찾기",
      exact: true,
    });
    if (!(await save.getAttribute("class"))?.includes("saved"))
      await save.click();
    await expect(save).toHaveClass(/saved/);
    await page.reload();
    await page.getByLabel("크리에이터 검색").fill(creatorName);
    await expect(
      page.getByRole("button", {
        name: creatorName + " 즐겨찾기",
        exact: true,
      }),
    ).toHaveClass(/saved/);
    const csv = await page.request.get("/api/export");
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain(creatorName);
    await page.goto("/settings/account");
    await page
      .getByLabel("계정 표시 이름", { exact: true })
      .fill("QA 브랜드 설정");
    await page.getByRole("button", { name: "계정 정보 저장" }).click();
    // Settings now has several forms, each with its own status line.
    await expect(
      page
        .locator("form", { has: page.getByLabel("계정 표시 이름") })
        .getByRole("status"),
    ).toContainText("저장했습니다");
    const admin = await browser.newContext();
    const ap = await admin.newPage();
    await login(ap, "admin");
    // D016/D060: the admin console requires a recent TOTP (aal2) session.
    await verifyAdminOtp(ap, accounts.admin.totpSecret);
    await ap.goto("/admin");
    await expect(
      ap.getByRole("heading", { name: "서비스 운영 현황" }),
    ).toBeVisible();
    await expect(
      ap.getByRole("heading", { name: "회원 관리", exact: true }),
    ).toBeVisible();
    await expect(
      ap.getByRole("heading", { name: "이용권 운영" }),
    ).toBeVisible();
    await ap.screenshot({
      path: `output/playwright/admin-${test.info().project.name}.png`,
      fullPage: true,
    });
    await admin.close();
    const removed = await cp.request.delete("/api/profile");
    expect(removed.status()).toBe(200);
    await cp.goto(`/creators/user-${fixtureAccounts.creator.id}`);
    await expect(
      cp.getByRole("heading", { name: "찾으시는 페이지가 없습니다" }),
    ).toBeVisible();
    const disposable = await page.request.post("/api/campaigns", {
      data: { ...brief, title: `QA 삭제검증 ${unique}`, status: "draft" },
    });
    expect(disposable.status()).toBe(201);
    const removeId = (await disposable.json()).id;
    expect(
      (await page.request.delete(`/api/campaigns?id=${removeId}`)).status(),
    ).toBe(200);
    await page.goto("/settings/account");
    await page.getByRole("button", { name: "로그아웃", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/login/);
    await cc.close();
  } finally {
    await creator.admin.auth.admin.deleteUser(creator.id);
    await brand.admin.auth.admin.deleteUser(brand.id);
  }
});
