import { expect, test } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { recruitmentFixture } from "../support/local-recruitment.mjs";
import { installSession, localSession } from "../support/local-session";
import { localTestEnv, sql } from "../support/local-qa.mjs";

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(localTestEnv().NEXT_PUBLIC_SUPABASE_URL ?? ""), "local Supabase only");
test("creator submits registered channel and private image attachment to the campaign owner", async ({ browser, baseURL }) => {
  const f = await recruitmentFixture();
  const { brand, other, creators } = f;
  const creator = creators[0];
  let campaignId: string | undefined;
  const contexts = [] as Awaited<ReturnType<typeof browser.newContext>>[];
  try {
    const campaign = await f.campaign("지원 첨부 캠페인", { job: true });
    campaignId = campaign.id;
    const brandSession = await localSession(brand), creatorSession = await localSession(creator), otherSession = await localSession(other);
    for (const session of [brandSession, creatorSession, otherSession]) { const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true }); contexts.push(context); await installSession(await context.newPage(), baseURL!, session); }
    const [brandPage, creatorPage, otherPage] = contexts.map((context) => context.pages()[0]);
    await creatorPage.setViewportSize({ width: 1280, height: 800 });
    await creatorPage.goto(`/campaigns/${campaign.id}`, { waitUntil: "domcontentloaded" });
    await creatorPage.waitForLoadState("networkidle");
    await expect(creatorPage.locator(".application-channel-preview")).toContainText("가상 모집 QA 채널");
    await expect(creatorPage.locator(".application-channel-preview a")).toHaveAttribute("href", /^https:\/\/www\.youtube\.com\/channel\//);
    await creatorPage.locator('input[type="file"]').setInputFiles({ name: "beauty.webp", mimeType: "image/webp", buffer: readFileSync("public/brands/beauty.webp") });
    await expect(creatorPage.getByText("beauty.webp")).toBeVisible();
    await creatorPage.getByLabel("지원 메시지").fill("이 캠페인에 제 채널로 참여하고 싶습니다");
    await creatorPage.getByRole("button", { name: "캠페인 지원" }).click();
    await expect(creatorPage.getByRole("status").filter({ hasText: "전송되었습니다" })).toBeVisible();
    mkdirSync("output/dev-a-db/evidence", { recursive: true });
    await creatorPage.screenshot({ path: "output/dev-a-db/evidence/application-desktop.png", fullPage: true });
    await creatorPage.setViewportSize({ width: 360, height: 780 });
    await creatorPage.screenshot({ path: "output/dev-a-db/evidence/application-360.png", fullPage: true });
    await brandPage.goto("/dashboard/proposals", { waitUntil: "domcontentloaded" });
    await expect(brandPage.getByText("지원한 YouTube 채널")).toBeVisible();
    await expect(brandPage.getByText("가상 모집 QA 채널")).toBeVisible();
    const fileLink = brandPage.getByRole("link", { name: /이미지 보기 · beauty\.webp/ });
    await expect(fileLink).toBeVisible();
    const downloadUrl = await fileLink.getAttribute("href");
    const fileResponse = await brandPage.request.get(downloadUrl!);
    expect(fileResponse.ok()).toBeTruthy();
    await brandPage.screenshot({ path: "output/dev-a-db/evidence/application-workspace-desktop.png", fullPage: true });
    await brandPage.setViewportSize({ width: 360, height: 780 });
    await brandPage.screenshot({ path: "output/dev-a-db/evidence/application-workspace-360.png", fullPage: true });
    const otherResponse = await otherPage.request.get(downloadUrl!);
    expect(otherResponse.status()).toBe(404);
  } finally {
    for (const context of contexts) await context.close();
    if (campaignId) sql(`delete from public.proposals where campaign_id='${campaignId}'; delete from public.campaigns where id='${campaignId}';`);
    sql(`delete from public.brand_profiles where owner_id='${brand.id}';`);
    await f.cleanup();
  }
});

test("creator submits a showcase application with the same channel snapshot and private file",async({browser,baseURL})=>{
 const f=await recruitmentFixture();const creator=f.creators[0],other=f.other,contexts=[] as Awaited<ReturnType<typeof browser.newContext>>[];let campaignId:string|undefined;
 try{
  const creatorSession=await localSession(creator),otherSession=await localSession(other);const fixture=await f.campaign("개인 모집 파일 신청",{status:"draft"});campaignId=fixture.id;sql(`update public.campaigns set is_demo=true,seed_id='public-example-local-${fixture.id}',status='closed' where id='${fixture.id}';insert into adme_ops.campaign_showcases(campaign_id,advertiser_name,brief,story,image_key,recruit_until) values('${fixture.id}','달빛상점','{"title":"개인 모집 파일 신청","product":"협업 상품","category":"뷰티","format":"YouTube","budget_krw":500000,"goal":"채널 소개와 자료를 받습니다","target_audience":"성인 크리에이터"}','{"introduction":"채널과 자료를 전달하는 모집입니다","requirements":["본인 채널"],"guide":["개인 경험 설명"],"deliverables":["영상 1편"],"timeline":["12월 모집"],"application":"지원서는 제출자 계정에 저장됩니다"}','beauty',now()+interval'1 day');`);
  for(const session of [creatorSession,otherSession]){const c=await browser.newContext({baseURL,ignoreHTTPSErrors:true});contexts.push(c);await installSession(await c.newPage(),baseURL!,session);}
  const [creatorPage,otherPage]=contexts.map(c=>c.pages()[0]);await creatorPage.setViewportSize({width:1280,height:800});await creatorPage.goto(`/dashboard/activity/${campaignId}`,{waitUntil:"domcontentloaded"});await creatorPage.waitForLoadState("networkidle");
  await expect(creatorPage.locator(".application-channel-preview")).toContainText("가상 모집 QA 채널");await creatorPage.locator('input[type="file"]').setInputFiles({name:"beauty.webp",mimeType:"image/webp",buffer:readFileSync("public/brands/beauty.webp")});await expect(creatorPage.getByText("beauty.webp")).toBeVisible();await creatorPage.getByLabel("지원 메시지").fill("공개 모집 예시에 제 채널과 자료를 전달합니다");await creatorPage.getByRole("button",{name:"지원서 제출"}).click();await expect(creatorPage.getByRole("status")).toContainText("지원 완료");
  await expect(creatorPage.getByRole("link",{name:/beauty\.webp/})).toBeVisible();const application=await creatorSession.db.from("private_campaign_applications").select("channel_snapshot,status").eq("campaign_id",campaignId).single();expect(application.data?.status).toBe("submitted");expect(application.data?.channel_snapshot?.name).toBe("가상 모집 QA 채널");
  const fileId=sql(`select id from public.application_files where campaign_id='${campaignId}' and private_owner_id='${creator.id}' limit 1`).trim();expect(fileId).toMatch(/^[0-9a-f-]{36}$/);const denied=await otherPage.request.get(`/api/application-files/${fileId}`);expect(denied.status()).toBe(404);
  await creatorPage.screenshot({path:"output/dev-a-db/evidence/showcase-application-desktop.png",fullPage:true});await creatorPage.setViewportSize({width:360,height:780});await creatorPage.screenshot({path:"output/dev-a-db/evidence/showcase-application-360.png",fullPage:true});
 }finally{for(const c of contexts)await c.close();if(campaignId)sql(`delete from public.private_campaign_applications where campaign_id='${campaignId}' and owner_id='${creator.id}';delete from public.application_files where campaign_id='${campaignId}' and uploader_id='${creator.id}';`);await f.cleanup();}
});
