import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  localAccount,
  localSession,
  installSession,
} from "../support/local-session";
import { localTestEnv, sql } from "../support/local-qa.mjs";
import { readFileSync } from "node:fs";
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
  const advertiserName = `QA 광고사 ${crypto.randomUUID().slice(0,8)}`;
  let collab: string | undefined, thread: string | undefined;
  const contexts = [] as Awaited<ReturnType<typeof browser.newContext>>[];
  try {
    sql(`insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published) values('${requester.id}','${advertiserName}','교육','대화 화면 검증을 위한 격리 브랜드입니다',true) on conflict(owner_id) do update set brand_name=excluded.brand_name,industry=excluded.industry,introduction=excluded.introduction,published=excluded.published;`);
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
    await expect(requesterPage.locator(".chat-composer")).toBeVisible();
    await requesterPage.locator('.chat-composer input[type="file"]').setInputFiles({ name: "beauty.webp", mimeType: "image/webp", buffer: readFileSync("public/brands/beauty.webp") });
    await expect(requesterPage.getByText("beauty.webp")).toBeVisible();
    await requesterPage.getByLabel("메시지").fill("협업을 함께하고 싶습니다");
    await requesterPage.getByRole("button", { name: "전송", exact: true }).click();
    await expect(
      requesterPage.locator(".chat-messages").getByText("협업을 함께하고 싶습니다"),
    ).toBeVisible();
    await ownerPage.goto(`/chats/${thread}`);
    await expect(ownerPage.locator(".chat-messages").getByText("협업을 함께하고 싶습니다")).toBeVisible({
      timeout: 15000,
    });
    await expect(ownerPage.getByRole("heading", { name: advertiserName })).toBeVisible();
    await expect(ownerPage.locator(".chat-attachments img")).toBeVisible();
    const imageUrl = await ownerPage.locator(".chat-attachments img").getAttribute("src");
    expect(imageUrl).toBeTruthy();
    const imageResponse = await ownerPage.request.get(imageUrl!);
    expect(imageResponse.ok()).toBeTruthy();
    await ownerPage.getByRole("button", { name: "메시지 신고" }).click();
    await ownerPage.getByLabel("신고 사유").fill("원치 않는 반복 메시지가 포함되어 신고합니다");
    await ownerPage.getByRole("button", { name: "신고 제출" }).click();
    await expect(ownerPage.getByText("신고를 접수했습니다")).toBeVisible();
    await ownerPage.goto("/jobs");
    await ownerPage.screenshot({ path: "output/dev-a-db/evidence/jobs-desktop.png", fullPage: true });
    await ownerPage.setViewportSize({ width: 360, height: 780 });
    await ownerPage.screenshot({ path: "output/dev-a-db/evidence/jobs-360.png", fullPage: true });
    await ownerPage.setViewportSize({ width: 1280, height: 800 });
    // Wait for hydration (the client's first thread fetch); typing into the server-rendered textarea is
    // discarded, and networkidle never settles because the page polls for new messages.
    const hydrated = ownerPage.waitForResponse((r) => r.url().includes(`/api/direct-threads/${thread}`));
    await ownerPage.goto(`/chats/${thread}`);
    await hydrated;
    await ownerPage
      .getByLabel("메시지")
      .fill("일정과 아이디어를 이야기 나눠요");
    await ownerPage.getByRole("button", { name: "전송", exact: true }).click();
    await expect(
      requesterPage.locator(".chat-messages").getByText("일정과 아이디어를 이야기 나눠요"),
    ).toBeVisible({ timeout: 15000 });
    await ownerPage.reload();
    mkdirSync("output/dev-a-db/evidence", { recursive: true });
    await expect(ownerPage.getByRole("heading", { name: advertiserName })).toBeVisible();
    await expect(ownerPage.locator(".chat-messages").getByText("일정과 아이디어를 이야기 나눠요")).toBeVisible();
    await ownerPage.setViewportSize({ width: 1280, height: 800 });
    await ownerPage.screenshot({ path: "output/dev-a-db/evidence/chat-desktop.png" });
    await ownerPage.setViewportSize({ width: 360, height: 780 });
    await ownerPage.screenshot({ path: "output/dev-a-db/evidence/chat-360.png" });
    await ownerPage.setViewportSize({ width: 1280, height: 800 });
    await ownerPage.getByRole("button", { name: "상대 차단" }).click();
    await expect(ownerPage.getByRole("button", { name: "차단됨" })).toBeVisible();
    await requesterPage.reload({ waitUntil: "domcontentloaded" });
    expect(await requesterPage.getByLabel("메시지").isDisabled()).toBe(true);
    const blockedSend = await requesterPage.request.post(`/api/direct-threads/${thread}`, { data: { body: "차단 이후 전송 거부 확인" } });
    expect(blockedSend.status()).toBe(403);
    const outsider = await thirdPage.request.get(
      `/api/direct-threads/${thread}`,
    );
    expect(outsider.status()).toBe(404);
    await requesterPage.setViewportSize({ width: 360, height: 780 });
    await ownerPage.setViewportSize({ width: 360, height: 780 });
    for (const page of [requesterPage, ownerPage]) {
      await page.setViewportSize({ width: 360, height: 780 });
      await page.reload({ waitUntil: "domcontentloaded" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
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
