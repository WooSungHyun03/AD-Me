import { test, expect } from "@playwright/test";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";
import { localTestEnv, sql } from "../support/local-qa.mjs";
const env = localTestEnv();
test.skip(
  !/^http:\/\/(127\.0\.0\.1|localhost):/.test(
    env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  ),
  "local Supabase only",
);
test("direct chat delivers both ways, blocks outsider and fits mobile", async ({
  browser,
  baseURL,
}) => {
  const owner = await localAccount("creator", "direct-owner"),
    requester = await localAccount("brand", "direct-requester"),
    third = await localAccount("brand", "direct-third");
  let collab: string | undefined, thread: string | undefined;
  const contexts = [] as Awaited<ReturnType<typeof browser.newContext>>[];
  try {
    const sessionOwner = await localSession(owner),
      sessionRequester = await localSession(requester),
      sessionThird = await localSession(third);
    const post = await sessionOwner.db
      .from("creator_collabs")
      .insert({
        owner_id: owner.id,
        title: "함께 만들 크리에이터 모집",
        description: "영상 콘텐츠를 함께 기획하고 제작합니다",
        categories: ["교육"],
        format: "영상",
        recruit_until: new Date(Date.now() + 86400000 * 3)
          .toISOString()
          .slice(0, 10),
      })
      .select("id")
      .single();
    expect(post.error).toBeNull();
    collab = post.data!.id;
    for (const session of [sessionOwner, sessionRequester, sessionThird]) {
      const c = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
      contexts.push(c);
      await installSession(await c.newPage(), baseURL!, session);
    }
    const [ownerPage, requesterPage, thirdPage] = await Promise.all(
      contexts.map((c) => c.pages()[0]),
    );
    await requesterPage.goto(`/collabs/${collab}`);
    await requesterPage.getByRole("button", { name: "채팅 문의" }).click();
    await expect(requesterPage).toHaveURL(/\/chats\/[a-f0-9-]{36}/);
    thread = requesterPage.url().split("/").at(-1)!;
    await requesterPage.getByLabel("메시지").fill("협업을 함께하고 싶습니다");
    await requesterPage.getByRole("button", { name: "보내기" }).click();
    await expect(
      requesterPage.getByText("협업을 함께하고 싶습니다"),
    ).toBeVisible();
    await ownerPage.goto(`/chats/${thread}`);
    await expect(ownerPage.getByText("협업을 함께하고 싶습니다")).toBeVisible({
      timeout: 15000,
    });
    await ownerPage
      .getByLabel("메시지")
      .fill("일정과 아이디어를 이야기 나눠요");
    await ownerPage.getByRole("button", { name: "보내기" }).click();
    await expect(
      requesterPage.getByText("일정과 아이디어를 이야기 나눠요"),
    ).toBeVisible({ timeout: 15000 });
    const outsider = await thirdPage.request.get(
      `/api/direct-threads/${thread}`,
    );
    expect(outsider.status()).toBe(404);
    await requesterPage.setViewportSize({ width: 360, height: 780 });
    await ownerPage.setViewportSize({ width: 360, height: 780 });
    for (const p of [
      "/collabs",
      `/collabs/new`,
      `/collabs/${collab}`,
      "/chats",
      `/chats/${thread}`,
    ]) {
      await requesterPage.goto(p);
      await expect
        .poll(() =>
          requesterPage.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true);
    }
    for (const p of [
      "/collabs",
      `/collabs/new`,
      `/collabs/${collab}`,
      "/chats",
      `/chats/${thread}`,
    ]) {
      await ownerPage.goto(p);
      await expect
        .poll(() =>
          ownerPage.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true);
    }
    await ownerPage.goto(`/collabs/${collab}`);
    await ownerPage.getByRole("button", { name: "모집 마감" }).click();
    await expect(ownerPage.getByText(/모집 종료/)).toBeVisible();
    await ownerPage.getByRole("button", { name: "모집 다시 열기" }).click();
    await ownerPage.getByRole("button", { name: "수정" }).click();
    await ownerPage
      .getByLabel("제목", { exact: true })
      .fill("함께 만들 크리에이터 모집 수정");
    await ownerPage.getByRole("button", { name: "저장" }).click();
    await expect(
      ownerPage.getByRole("heading", {
        name: "함께 만들 크리에이터 모집 수정",
      }),
    ).toBeVisible();
    ownerPage.once("dialog", (dialog) => dialog.accept());
    await ownerPage.getByRole("button", { name: "삭제" }).click();
    await expect(ownerPage).toHaveURL(/\/collabs$/);
  } finally {
    for (const c of contexts) await c.close();
    if (thread)
      sql(`delete from adme_messaging.direct_threads where id='${thread}'`);
    if (collab) sql(`delete from public.creator_collabs where id='${collab}'`);
    for (const a of [owner, requester, third])
      await a.admin.auth.admin.deleteUser(a.id);
  }
});
