import { test, expect } from "@playwright/test";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";

test("account settings saves and notification has one entry while logout is confined to settings", async ({
  page,
  baseURL,
}, info) => {
  page.on("pageerror", (e) => console.log("BROWSER_ERROR", e.message));
  page.on("console", (e) => {
    if (e.type() === "error")
      console.log("CONSOLE_ERROR", e.text().slice(0, 700));
  });
  page.on("requestfailed", (r) =>
    console.log(
      "REQUEST_FAILED",
      new URL(r.url()).pathname,
      r.failure()?.errorText,
    ),
  );
  const account = await localAccount("brand", "reconstruction-nav");
  try {
    const session = await localSession(account);
    expect((await session.db.rpc("account_access")).data).toBe(true);
    await installSession(page, baseURL!, session);
    const nav = await page.request.get("/api/navigation");
    expect(nav.status(), await nav.text()).toBe(200);
    await page.goto("/dashboard");
    await expect(page.locator('header a[href="/dashboard#notifications"]')).toHaveCount(
      1,
    );
    await expect(page.locator('main a[href="/dashboard#notifications"]')).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "로그아웃", exact: true }),
    ).toHaveCount(0);
    await page.goto("/settings/account");
    await page
      .getByLabel("계정 표시 이름", { exact: true })
      .fill("내 정보 저장 검증");
    await page
      .getByRole("button", { name: "계정 정보 저장", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "계정 이름을 저장했습니다" }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByLabel("계정 표시 이름", { exact: true }),
    ).toHaveValue("내 정보 저장 검증");
    await expect(page.locator('main a[href="/dashboard#notifications"]')).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "로그아웃", exact: true }),
    ).toHaveCount(1);
    await page.screenshot({
      path: `output/reconstruction-20261130/after-settings-${info.project.name}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "로그아웃", exact: true }).click();
    await expect(page).toHaveURL(baseURL! + "/");
    await expect(page.locator('header a[href="/dashboard#notifications"]')).toHaveCount(
      0,
    );
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/login/);
  } finally {
    await account.admin.auth.admin.deleteUser(account.id);
  }
});
