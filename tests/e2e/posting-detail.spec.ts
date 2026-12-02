import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { dropCreatorProfile, ensureCreatorProfile, ensureVerifiedChannel, localAccounts, localTestEnv, sql } from "../support/local-qa.mjs";
import { localAccount } from "../support/local-session";

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(localTestEnv().NEXT_PUBLIC_SUPABASE_URL ?? ""), "local Supabase only");

test("collaboration call reads like a job listing with requirements, process and a summary card", async ({ page }) => {
  const accounts = localAccounts();
  const title = `상세 모집 검증 ${randomUUID().slice(0, 8)}`;
  const details = JSON.stringify({
    headcount: 2,
    requirements: ["요리 콘텐츠를 직접 제작하는 채널", "주말 촬영이 가능한 분"],
    preferred: ["구독자 규모가 비슷한 채널"],
    process: ["기획 통화", "각자 촬영", "초안 확인"],
    deliverables: ["각자 채널에 영상 1편"],
    benefits: ["서로의 구독자에게 소개"],
    schedule: "12월 중 촬영",
    apply: "채팅 문의로 채널 링크를 보내주세요",
  });
  const id = sql(
    `insert into public.creator_collabs(owner_id,title,description,categories,format,recruit_until,details) values('${accounts.creator.id}','${title}','함께 만드는 협업 소개 글입니다',array['푸드'],'영상',current_date+9,'${details}'::jsonb) returning id`,
  ).trim().split("\n")[0];
  try {
    await page.goto(`/collabs/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    for (const heading of ["협업 소개", "지원 자격", "우대 사항", "진행 방식", "산출물", "혜택·조건", "일정", "지원 방법"])
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(page.getByText("요리 콘텐츠를 직접 제작하는 채널")).toBeVisible();
    const summary = page.getByLabel("모집 요약");
    await expect(summary).toContainText("2명");
    await expect(page.getByText(/모집 중 · D-\d+/)).toBeVisible();
    await expect(summary.getByRole("link", { name: "채팅 문의" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Contact details are refused in posting text.
    expect(() => sql(`update public.creator_collabs set details='{"apply":"문의 010-1234-5678"}' where id='${id}'`)).toThrow();
  } finally {
    sql(`delete from public.creator_collabs where id='${id}'`);
  }
});

test("creator directory leads with verified creators and no longer lists registered profiles", async ({ page }) => {
  // Own verified creator: other specs may remove the shared QA creator profile.
  const creator = await localAccount("creator", "spotlight");
  const own = ensureCreatorProfile(creator.id);
  ensureVerifiedChannel(creator.id);
  try {
    await page.goto("/creators");
    // Verified creators lead the same grid as the YouTube channels; there is no separate box or HOT badge.
    await expect(page.getByTestId("verified-creator").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "HOT · 인증 크리에이터" })).toHaveCount(0);
    await expect(page.getByText("AD Me 등록 크리에이터")).toHaveCount(0);
    await expect(page.getByText("HOT", { exact: true })).toHaveCount(0);
    const order = await page.evaluate(() => {
      const first = document.querySelector('[data-testid="verified-creator"]')!;
      return Boolean(first.compareDocumentPosition(document.querySelector('[data-testid="youtube-channel"]')!) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order).toBe(true);
  } finally {
    dropCreatorProfile(own);
    sql(`delete from adme_ops.channel_claims where owner_id='${creator.id}'`);
    await creator.admin.auth.admin.deleteUser(creator.id);
  }
});
