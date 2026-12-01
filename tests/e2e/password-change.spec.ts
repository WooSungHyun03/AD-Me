import { test, expect } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { localClient, localRuntime } from "../support/local-qa.mjs";
import { qaSignupConsent } from "../support/consent-fixture.mjs";

test("changes the password after reauthentication and requires the new credential", async ({
  page,
}) => {
  const admin = localClient(localRuntime().SERVICE_ROLE_KEY);
  const email = `password-change-${randomUUID()}@example.test`;
  const currentPassword = randomBytes(24).toString("base64url");
  const newPassword = randomBytes(24).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: currentPassword,
    email_confirm: true,
    user_metadata: {
      ...qaSignupConsent,
      role: "brand",
      name: "비밀번호 변경 검증",
    },
  });
  expect(error).toBeNull();
  try {
    await page.goto("/login");
    await page.getByLabel("이메일", { exact: true }).fill(email);
    await page.getByLabel("비밀번호", { exact: true }).fill(currentPassword);
    await page.getByRole("button", { name: "로그인", exact: true }).click();
    await expect(page).toHaveURL(/dashboard/);

    await page.goto("/settings/security");
    const form = page.getByRole("region", { name: "비밀번호 변경" });
    await form
      .getByLabel("현재 비밀번호", { exact: true })
      .fill(currentPassword);
    await form.getByLabel("새 비밀번호", { exact: true }).fill(newPassword);
    await form
      .getByLabel("새 비밀번호 확인", { exact: true })
      .fill(currentPassword);
    await form
      .getByRole("button", { name: "비밀번호 변경", exact: true })
      .click();
    await expect(form.getByRole("alert")).toContainText(
      "새 비밀번호가 서로 다릅니다",
    );

    await form.getByLabel("현재 비밀번호", { exact: true }).fill(newPassword);
    await form.getByLabel("새 비밀번호", { exact: true }).fill(currentPassword);
    await form
      .getByLabel("새 비밀번호 확인", { exact: true })
      .fill(currentPassword);
    await form
      .getByRole("button", { name: "비밀번호 변경", exact: true })
      .click();
    await expect(form.getByRole("alert")).toContainText("현재 비밀번호");

    await form
      .getByLabel("현재 비밀번호", { exact: true })
      .fill(currentPassword);
    await form.getByLabel("새 비밀번호", { exact: true }).fill(newPassword);
    await form
      .getByLabel("새 비밀번호 확인", { exact: true })
      .fill(newPassword);
    await form
      .getByRole("button", { name: "비밀번호 변경", exact: true })
      .click();
    await expect(page).toHaveURL(/\/login\?password=changed/);
    await expect(page.getByRole("status")).toContainText(
      "비밀번호를 변경했습니다",
    );

    expect(
      (
        await localClient().auth.signInWithPassword({
          email,
          password: currentPassword,
        })
      ).error?.code,
    ).toBe("invalid_credentials");
    await page.getByLabel("이메일", { exact: true }).fill(email);
    await page.getByLabel("비밀번호", { exact: true }).fill(newPassword);
    await page.getByRole("button", { name: "로그인", exact: true }).click();
    await expect(page).toHaveURL(/dashboard/);
  } finally {
    if (data.user) await admin.auth.admin.deleteUser(data.user.id);
  }
});
