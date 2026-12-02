import { expect, test } from "@playwright/test";
import { localAccounts, localTestEnv, sql } from "../support/local-qa.mjs";
import { installSession, localSession } from "../support/local-session";

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(localTestEnv().NEXT_PUBLIC_SUPABASE_URL ?? ""), "local Supabase only");

test("chat supports unread counts, replies, deleting, searching, pinning and leaving", async ({ browser, baseURL }) => {
  const accounts = localAccounts();
  sql(`delete from adme_messaging.direct_threads where requester_id='${accounts.brand.id}' or owner_id='${accounts.brand.id}'`);
  const collab = sql(
    `insert into public.creator_collabs(owner_id,title,description,categories,format,recruit_until) values('${accounts.creator.id}','채팅 기능 검증 협업','채팅 기능을 확인하는 모집입니다',array['푸드'],'영상',current_date+9) returning id`,
  ).trim().split("\n")[0];
  const brandSession = await localSession(accounts.brand);
  const creatorSession = await localSession(accounts.creator);
  const contexts = [] as Awaited<ReturnType<typeof browser.newContext>>[];
  try {
    const thread = (await brandSession.db.rpc("direct_thread_start", { p_context: "collab", p_context_id: collab })).data as string;
    expect(thread).toBeTruthy();
    const open = async (session: typeof brandSession) => {
      const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
      contexts.push(context);
      const page = await context.newPage();
      await installSession(page, baseURL!, session);
      return page;
    };
    const brand = await open(brandSession), creator = await open(creatorSession);
    const room = async (page: typeof brand) => {
      await page.goto(`/chats/${thread}`);
      await page.waitForLoadState("networkidle");
    };
    const bubble = (page: typeof brand, text: string) => page.locator(".kk-bubble", { hasText: text }).first();

    await room(brand);
    await brand.getByLabel("메시지").fill("안녕하세요 협업 문의드려요");
    await brand.getByRole("button", { name: "전송", exact: true }).click();
    await expect(bubble(brand, "안녕하세요 협업 문의드려요")).toBeVisible();
    // The other side has not read it yet: a "1" marker and a count on the list.
    await expect(brand.locator(".kk-unread")).toHaveText("1");
    await creator.goto("/chats");
    await expect(creator.getByLabel("읽지 않은 메시지 1개")).toBeVisible();

    await room(creator);
    await bubble(creator, "안녕하세요 협업 문의드려요").click();
    await creator.getByRole("button", { name: "답장", exact: true }).click();
    await expect(creator.getByText(/에게 답장/).first()).toBeVisible();
    await creator.getByLabel("메시지").fill("네, 좋아요");
    await creator.getByRole("button", { name: "전송", exact: true }).click();
    await expect(creator.locator(".kk-quote")).toContainText("안녕하세요 협업 문의드려요");

    await room(brand);
    await expect(brand.locator(".kk-quote")).toContainText("안녕하세요 협업 문의드려요");
    await expect(brand.locator(".kk-unread")).toHaveCount(0);

    await brand.getByRole("button", { name: "대화 검색" }).click();
    await brand.getByLabel("대화 내용 검색").fill("좋아요");
    await expect(brand.getByText("1/1")).toBeVisible();
    await brand.getByRole("button", { name: "닫기" }).click();

    await bubble(brand, "안녕하세요 협업 문의드려요").click();
    await brand.getByRole("button", { name: "삭제", exact: true }).click();
    await brand.getByRole("button", { name: "정말 삭제" }).click();
    await expect(brand.locator(".kk-bubble.deleted")).toContainText("삭제된 메시지입니다");
    await room(creator);
    await expect(creator.locator(".kk-bubble.deleted")).toContainText("삭제된 메시지입니다");
    // A reply that quoted the deleted message no longer exposes its text.
    await expect(creator.locator(".kk-quote")).toContainText("삭제된 메시지입니다");
    await expect(creator.locator(".kk-quote")).not.toContainText("안녕하세요 협업 문의드려요");

    await brand.getByRole("button", { name: "고정", exact: true }).click();
    await expect(brand.getByText("대화를 맨 위에 고정했어요")).toBeVisible();
    await brand.goto("/chats");
    await expect(brand.getByLabel("고정됨")).toBeVisible();

    await room(brand);
    await brand.getByRole("button", { name: "나가기", exact: true }).click();
    await brand.getByRole("button", { name: "정말 나가기" }).click();
    await expect(brand).toHaveURL(/\/chats$/);
    await expect(brand.getByText("아직 시작한 대화가 없습니다")).toBeVisible();
    expect(await brand.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    for (const context of contexts) await context.close();
    sql(`delete from adme_messaging.direct_threads where context_id='${collab}'; delete from public.creator_collabs where id='${collab}'`);
  }
});
