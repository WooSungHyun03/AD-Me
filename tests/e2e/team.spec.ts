import { expect, test, type Page } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { qaSignupConsent } from "../support/consent-fixture.mjs";
import { localClient, localRuntime } from "../support/local-qa.mjs";

const admin = () => localClient(localRuntime().SERVICE_ROLE_KEY);
async function brand(name: string) {
  const email = `d071-e2e-${randomUUID()}@example.test`,
    password = randomBytes(18).toString("base64url");
  const r = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { ...qaSignupConsent, role: "brand", name },
  });
  expect(r.error).toBeNull();
  return { id: r.data.user!.id, email, password, name };
}
async function login(page: Page, u: { email: string; password: string }) {
  await page.getByLabel("이메일", { exact: true }).fill(u.email);
  await page.getByLabel("비밀번호", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
}

test("D071 free team: create, email-bound invite through sign-in, last-admin rule and leave", async ({
  page,
  browser,
  baseURL,
}, info) => {
  const lead = await brand("D071 팀장"),
    staff = await brand("D071 담당자");
  const other = await browser.newContext({
    baseURL,
    viewport: info.project.use.viewport,
  });
  try {
    await page.goto("/login?next=/settings");
    await login(page, lead);
    await expect(page).toHaveURL(/\/settings$/);
    const panel = page.getByRole("region", { name: "팀", exact: true });
    await panel.getByLabel("새 팀 이름").fill("D071 에이전시");
    await panel.getByRole("button", { name: "팀 만들기" }).click();
    await expect(panel.getByRole("status")).toContainText(
      "D071 에이전시 팀을 만들었습니다",
    );
    const team = panel.getByTestId("team");
    await expect(team.getByRole("heading")).toContainText("내 역할 관리자");

    await team.getByLabel("초대할 이메일").fill(staff.email);
    await team.getByRole("button", { name: "초대 링크 만들기" }).click();
    const link = await team.getByLabel(/초대 링크/).inputValue();
    expect(link).toMatch(/\/team\/join#[a-f0-9]{64}$/);
    await expect(
      team.getByRole("list", { name: "D071 에이전시 대기 중인 초대" }),
    ).toContainText(staff.email);

    // The link opened before sign-in survives the login round trip, without the token in any URL.
    const joiner = await other.newPage();
    await joiner.goto(link);
    await expect(joiner).toHaveURL((url) => url.pathname === "/team/join");
    await joiner.getByRole("button", { name: "팀 초대 수락" }).click();
    await joiner
      .getByRole("alert")
      .filter({ hasText: "로그인한 뒤" })
      .getByRole("link", { name: "로그인" })
      .click();
    await login(joiner, staff);
    await expect(joiner).toHaveURL((url) => url.pathname === "/team/join");
    await joiner.getByRole("button", { name: "팀 초대 수락" }).click();
    await expect(joiner.getByRole("status")).toContainText("팀에 참여했습니다");
    await joiner.screenshot({
      path: `output/playwright/d071-join-${info.project.name}.png`,
    });

    await page.reload();
    await expect(
      team.getByRole("list", { name: "D071 에이전시 구성원" }),
    ).toContainText("D071 담당자 · 구성원");
    await team.getByRole("button", { name: "팀 나가기" }).click();
    await expect(panel.getByRole("alert")).toContainText(
      "마지막 관리자는 나갈 수 없습니다",
    );
    // Role change keeps one admin; a pending invite can be revoked before it is used.
    await team.getByRole("button", { name: "관리자로 지정" }).click();
    await expect(
      team.getByRole("list", { name: "D071 에이전시 구성원" }),
    ).toContainText("D071 담당자 · 관리자");
    await team.getByRole("button", { name: "구성원으로 변경" }).click();
    await expect(
      team.getByRole("list", { name: "D071 에이전시 구성원" }),
    ).toContainText("D071 담당자 · 구성원");
    const spare = `d071-spare-${randomUUID()}@example.test`;
    await team.getByLabel("초대할 이메일").fill(spare);
    await team.getByRole("button", { name: "초대 링크 만들기" }).click();
    const pendingInvites = team.getByRole("list", {
      name: "D071 에이전시 대기 중인 초대",
    });
    await expect(pendingInvites).toContainText(spare);
    await team.getByRole("button", { name: `${spare} 초대 철회` }).click();
    await expect(panel.getByRole("status")).toContainText(
      "초대를 철회했습니다",
    );
    await expect(pendingInvites).toHaveCount(0);
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).resolves.toBe(true);
    await panel.screenshot({
      path: `output/playwright/d071-team-${info.project.name}.png`,
    });

    await joiner.goto("/settings");
    const mine = joiner.getByTestId("team");
    await expect(mine.getByRole("heading")).toContainText("내 역할 구성원");
    await expect(mine.getByLabel("초대할 이메일")).toHaveCount(0);
    await expect(mine.getByRole("button", { name: "내보내기" })).toHaveCount(0);
    await mine.getByRole("button", { name: "팀 나가기" }).click();
    await expect(
      joiner.getByRole("status").filter({ hasText: "팀에서 나갔습니다" }),
    ).toBeVisible();
    await expect(joiner.getByTestId("team")).toHaveCount(0);
  } finally {
    await other.close();
    for (const u of [lead, staff])
      expect((await admin().auth.admin.deleteUser(u.id)).error).toBeNull();
  }
});
