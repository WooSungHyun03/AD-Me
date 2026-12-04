import { expect, test, type Locator } from "@playwright/test";
import { channels } from "./support/youtube";

async function expectReadableAction(action: Locator) {
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeVisible();
  await expect(action).toBeEnabled();
  const dimensions = await action.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const label = document.createRange();
    label.selectNodeContents(node);
    const ink = label.getBoundingClientRect();
    const style = getComputedStyle(node);
    const rgb = (value: string) =>
      (value.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
    const luminance = (value: string) =>
      rgb(value)
        .map((n) => {
          const s = n / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        })
        .reduce(
          (sum, channel, index) =>
            sum + channel * [0.2126, 0.7152, 0.0722][index],
          0,
        );
    const l1 = luminance(style.color);
    const l2 = luminance(style.backgroundColor);
    const hit = document.elementFromPoint(
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
    );
    return {
      contained: rect.left >= -1 && rect.right <= innerWidth + 1,
      readable: ink.left >= rect.left - 1 && ink.right <= rect.right + 1,
      hit: Boolean(hit && node.contains(hit)),
      height: rect.height,
      contrast: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05),
    };
  });
  expect(dimensions).toMatchObject({
    contained: true,
    readable: true,
    hit: true,
  });
  expect(dimensions.height).toBeGreaterThanOrEqual(44);
  expect(dimensions.contrast).toBeGreaterThanOrEqual(4.5);
  await action.click({ trial: true });
}

test("bulk-send pass and all primary pricing actions have visible, readable targets", async ({
  page,
}) => {
  await page.goto("/pricing");
  await expectReadableAction(
    page.getByRole("link", { name: "시작하기" }).first(),
  );
  // Posting is free now; the bulk-send pass stands in for a purchasable product.
  const posting = page.getByTestId("pricing-bulk_apply");
  const available = page.getByRole("heading", {
    name: "지금 이용할 수 있는 기능",
  });
  if (await available.isVisible()) {
    await expect(posting).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "이용권 구매하기" }),
    ).toHaveCount(0);
    const draft = page.getByRole("link", { name: "캠페인 초안 작성" });
    await expectReadableAction(draft);
    await draft.click();
    await expect(page).toHaveURL(/\/campaigns\/new|\/login/);
    return;
  }
  for (const sku of ["brand_ai", "bulk_message", "campaign_match", "bulk_apply"]) {
    await expectReadableAction(
      page.getByTestId("pricing-" + sku).getByRole("button"),
    );
  }
  // The HOT boost is retired: no such product is offered.
  await expect(page.getByTestId("pricing-creator_hot")).toHaveCount(0);
  const purchase = posting.getByRole("button", { name: "이용권 구매하기" });
  await purchase.click();
  await expect(posting.getByRole("alert")).toContainText("로그인");
  await page.route("**/api/billing/orders", (route) =>
    route.fulfill({
      status: 503,
      json: { error: { message: "provider-internal diagnostic" } },
    }),
  );
  await purchase.click();
  await expect(posting.getByRole("alert")).toContainText(
    "현재 결제를 이용할 수 없습니다",
  );
  await expect(posting.getByRole("alert")).not.toContainText(
    "provider-internal",
  );
});

test("home navigation links reach the discovery and recommendation sections", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const hero = page.locator(".premium-hero");
  const recommend = hero.getByRole("link", { name: "AI 추천 받기" });
  await expectReadableAction(recommend);
  await recommend.click();
  await expect(page).toHaveURL(/\/recommendations$/);
  const form = page.getByRole("form", { name: "유튜버 추천 조건" });
  await expect(form.getByLabel("상품명·설명")).toBeVisible();
  await page.goto('/');
  await hero.getByRole("link", { name: "채널 둘러보기" }).click();
  await expect(page).toHaveURL(/\/creators$/);
  // The detailed filters are collapsed behind a disclosure on phones.
  if (isMobile) await page.locator("summary", { hasText: "상세 필터" }).click();
  await expect(page.getByRole("group", { name: "주제" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "메인 메뉴", includeHidden: true }),
  ).not.toContainText("AI 스튜디오");
});

test("official topic and sort persist in the public directory results", async ({
  page,
  isMobile,
}) => {
  await page.goto("/creators");
  const cards = page.getByTestId("youtube-channel");
  await expect(cards.filter({ hasText: channels[0].name })).toBeVisible();
  // On phones the disclosure closes itself after hydration; wait for that, then open it.
  const openFilters = async () => {
    if (!isMobile) return;
    const details = page.locator("details.cd-filters-details");
    if (await details.evaluate((d: HTMLDetailsElement) => d.open)) await expect.poll(() => details.evaluate((d: HTMLDetailsElement) => d.open)).toBe(false);
    await page.locator("summary", { hasText: "상세 필터" }).click();
    await expect(details).toHaveJSProperty("open", true);
  };
  await openFilters();
  await page.getByLabel("음식", { exact: true }).check();
  await page.getByLabel("정렬").selectOption("subscribers");
  await page.getByRole("button", { name: "필터 적용" }).click();
  await expect(page).toHaveURL(/topic=%EC%9D%8C%EC%8B%9D|topic=음식/);
  await expect(cards.first()).toContainText(channels[0].name);
  await expect(cards.filter({ hasText: channels[1].name })).toHaveCount(0);
  await openFilters();
  await page.getByLabel("음식", { exact: true }).uncheck();
  await page.getByLabel("테크·게임", { exact: true }).check();
  await page.getByRole("button", { name: "필터 적용" }).click();
  await expect(page.getByLabel("테크·게임", { exact: true })).toBeChecked();
  await expect(cards.filter({ hasText: channels[0].name })).toHaveCount(0);
});
