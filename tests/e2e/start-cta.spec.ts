import { expect, test } from "@playwright/test";
import { localAccount, localSession, installSession } from "../support/local-session";

// "시작하기" means signup only for visitors; signed-in accounts go to their workspace.
test("start buttons lead visitors to signup and signed-in accounts to the workspace", async ({ page, baseURL }) => {
  const start = (scope: string) =>
    page.locator(scope).getByRole("link", { name: "시작하기", exact: true });
  await page.goto("/");
  await expect(start(".home-closing")).toHaveAttribute("href", "/signup");
  const a = await localAccount("brand", "start-cta");
  try {
    await installSession(page, baseURL!, await localSession(a));
    await page.goto("/");
    await expect(start(".home-closing")).toHaveAttribute("href", "/dashboard");
    await page.goto("/pricing");
    await expect(start("main")).toHaveAttribute("href", "/dashboard");
  } finally {
    await a.admin.auth.admin.deleteUser(a.id);
  }
});
