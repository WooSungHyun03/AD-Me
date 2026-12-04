import { expect, test } from "@playwright/test";
import { localAccounts, localTestEnv } from "../support/local-qa.mjs";
import { installSession, localSession } from "../support/local-session";

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(localTestEnv().NEXT_PUBLIC_SUPABASE_URL ?? ""), "local Supabase only");

test("creator recommendations filter by subscriber range", async ({ page, baseURL }) => {
  await installSession(page, baseURL!, await localSession(localAccounts().creator));
  await page.goto("/recommendations/creator-partners");
  // AI review status is polled, so the network never goes idle; wait for the control instead.
  await page.getByRole("button", { name: "10만~100만" }).waitFor();
  await page.getByRole("button", { name: "10만~100만" }).click();
  const cards = page.locator(".affinity-card");
  await expect(cards.first()).toBeVisible();
  const counts = await page.locator(".affinity-subs").allTextContents();
  expect(counts.length).toBe(await cards.count());
  for (const text of counts) {
    const man = Number(text.match(/([\d.]+)만/)?.[1] ?? 0);
    expect(man).toBeGreaterThanOrEqual(10);
    expect(man).toBeLessThanOrEqual(100);
  }
  await expect(page.getByText("구독자 수가 공개되지 않은 크리에이터는 이 조건에서 제외돼요")).toBeVisible();
  await page.getByLabel("최소 구독자").fill("2000000");
  await page.getByLabel("최대 구독자").fill("1000");
  await expect(page.getByRole("alert").filter({ hasText: "최소 구독자가 최대보다 클 수 없어요" })).toBeVisible();
  await page.getByLabel("최소 구독자").fill("900000000");
  await page.getByLabel("최대 구독자").fill("");
  await expect(page.getByText("구독자 수 조건에 맞는 후보가 없어요")).toBeVisible();
  await page.getByRole("button", { name: "전체" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
