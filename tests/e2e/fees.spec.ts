import { test, expect } from "@playwright/test";

test("pricing separates advertiser and influencer products and omits the removed calculator", async ({
  page,
}) => {
  await page.goto("/pricing");
  await expect(
    page.getByRole("heading", { name: "협업에 필요한 만큼.", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "광고사를 위한 상품", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "인플루언서를 위한 상품", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("fee-simulator")).toHaveCount(0);
  await expect(
    page.getByText("수수료 가정 계산기", { exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
