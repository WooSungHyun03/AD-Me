import { expect, test } from "@playwright/test";

test("home explains AD Me before live directories and keeps primary destinations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("브랜드의 다음 장면");
  await expect(page.getByRole("heading", { name: "상품에 맞는 채널을 찾고 캠페인을 엽니다" })).toBeVisible();
  await expect(page.getByRole("link", { name: "AI 추천 받기" })).toHaveAttribute("href", "/recommendations");
  await expect(page.getByRole("link", { name: "상품 등록" })).toHaveAttribute("href", "/brand/products");
});

test("navigation and explore destinations use the requested labels and order", async ({ page, isMobile }) => {
  await page.goto("/creators");
  if (isMobile) await page.locator("summary", { hasText: "메뉴" }).click();
  const navigation = page.getByRole("navigation", { name: isMobile ? "모바일 전체 메뉴" : "메인 메뉴" });
  await expect(navigation.getByRole("link", { name: "탐색", exact: true })).toHaveAttribute("href", "/creators");
  await expect(navigation.getByRole("link", { name: "AI 추천", exact: true })).toBeVisible();
  await expect(navigation).not.toContainText("광고주");
  const expected = ["크리에이터", "크리에이터 협업", "광고주", "광고주 캠페인"];
  for (const path of ["/creators", "/collabs", "/brands", "/jobs"]) {
    await page.goto(path);
    const tabs = page.locator(".explore-tabs a");
    await expect(tabs).toHaveCount(4);
    await expect(tabs).toHaveText(expected);
  }
});

test("signed-out visitors can switch between advertiser and creator recommendations", async ({ page }) => {
  await page.goto("/recommendations");
  await expect(page.getByRole("heading", { name: "1. 해당 광고 아이템과 잘 맞는 인플루언서" })).toBeVisible();
  await page.getByRole("link", { name: /^인플루언서/ }).click();
  await expect(page).toHaveURL(/mode=creator/);
  await expect(page.getByRole("heading", { name: "인플루언서 AI 추천" })).toBeVisible();
  // The four creator recommendations are separate pages.
  for (const [name, path] of [
    ["1. 나와 잘 맞는 인플루언서", "/recommendations/influencers"],
    ["2. 나와 잘 맞는 협업공고", "/recommendations/collabs"],
    ["3. 나와 잘 맞는 광고주", "/recommendations/brands"],
    ["4. 나와 잘 맞는 캠페인 공고", "/recommendations/campaigns"],
  ] as const)
    await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveAttribute("href", path);
});

test("each creator recommendation is its own page with a sign-in prompt for visitors", async ({ page }) => {
  for (const path of ["influencers", "collabs", "brands", "campaigns"]) {
    const response = await page.goto(`/recommendations/${path}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "인플루언서 추천 항목" }).locator("[aria-current=page]")).toHaveCount(1);
  }
});
