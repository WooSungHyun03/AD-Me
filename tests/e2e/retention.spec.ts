import { localAccounts, localTestEnv } from "../support/local-qa.mjs";
import { verifyAdminOtp } from "./support/admin";
// D079: retention-period notice is public; the retention/re-apply controls are admin-only and record a run.
import { test, expect, type Page } from "@playwright/test";
const env = localTestEnv();
test.skip(
  !/^http:\/\/(127\.0\.0\.1|localhost):/.test(
    env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  ),
  "local Supabase only",
);
const accounts = localAccounts();
async function login(page: Page, acc: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("이메일", { exact: true }).fill(acc.email);
  await page.getByLabel("비밀번호", { exact: true }).fill(acc.password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
}

test("privacy notice does not invent unapproved retention periods or overflow", async ({
  page,
}) => {
  await page.goto("/privacy");
  // The current policy explicitly says exact periods and backup exceptions are
  // still under review. Do not make the public notice claim an unapproved term.
  await expect(page.getByText(/항목별 보유 기간.*확정 전입니다/)).toBeVisible();
  await expect(page.getByText(/정식 정책 승인 또는 준법 완료로 표시하지 않습니다/)).toBeVisible();
  await expect(page.getByTestId("retention-table")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("retention controls: non-admin refused, admin runs job and re-apply", async ({
  page,
  browser,
}) => {
  const other = await browser.newPage();
  await login(other, accounts.brand);
  for (const action of ["run", "snapshot", "reapply"])
    expect(
      (
        await other.request.post("/api/admin/retention", { data: { action } })
      ).status(),
    ).toBe(403);
  await other.close();

  await login(page, accounts.admin);
  await verifyAdminOtp(page, accounts.admin.totpSecret);
  await page.goto("/admin");
  const before = await page.getByTestId("retention-run").count();
  await page.getByRole("button", { name: "보존 작업 실행" }).click();
  await expect(page.getByText("보존 작업을 실행했습니다.")).toBeVisible();
  await expect(page.getByTestId("retention-run")).toHaveCount(
    Math.min(before + 1, 5),
  );
  await expect(page.getByTestId("retention-run").first()).toContainText("완료");
  expect(
    (
      await page.request.post("/api/admin/retention", {
        data: { action: "snapshot" },
      })
    ).ok(),
  ).toBe(true);
  await page.getByRole("button", { name: "복구 후 삭제 재적용" }).click();
  await expect(page.getByText("삭제 표시를 다시 적용했습니다.")).toBeVisible();
  expect(
    (
      await page.request.post("/api/admin/retention", {
        data: {
          action: "reapply",
          ledger: [
            {
              subject_kind: "upload",
              subject_id: "x",
              key_hashes: ["url:raw"],
              requested_at: "2026-01-01",
            },
          ],
        },
      })
    ).status(),
  ).toBe(400);
});
