import { expect, test } from "@playwright/test";

test("creator affinity discovery explains public profile matching", async ({ page }) => {
  await page.goto("/creators/collab");
  await expect(page.getByRole("heading", { name: "나와 잘 맞는 크리에이터" })).toBeVisible();
  await expect(page.getByText(/크리에이터 계정으로 로그인하면/)).toBeVisible();
  // The signed-out state gives a clear creator sign-in route; authenticated role checks
  // are covered by the existing isolated-account E2E harness.
  await expect(page.getByRole("link", { name: "크리에이터로 로그인하기" })).toBeVisible();
});
