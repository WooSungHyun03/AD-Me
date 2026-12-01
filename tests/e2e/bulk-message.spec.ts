import { test, expect } from "@playwright/test";
import { recruitmentFixture } from "../support/local-recruitment.mjs";
import { installSession, localSession } from "../support/local-session";
import { localTestEnv, sql } from "../support/local-qa.mjs";

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(localTestEnv().NEXT_PUBLIC_SUPABASE_URL ?? ""), "local Supabase only");
test("advertiser bulk message reaches registered creator and records delivery", async ({browser,baseURL})=>{
 const f=await recruitmentFixture();const creator=f.creators[0];const campaign=await f.campaign("일괄 발송 캠페인");const contexts=[] as Awaited<ReturnType<typeof browser.newContext>>[];
 // Sending is paid: give the fixture advertiser a paid delivery pass.
 sql(`with o as(insert into public.orders(owner_id,sku,amount,status,payment_key) values('${f.brand.id}','bulk_message',19000,'paid','bulk-e2e-'||gen_random_uuid()) returning id) insert into public.entitlements(owner_id,sku,order_id,expires_at,credits) select '${f.brand.id}','bulk_message',id,now()+interval'30 days',50 from o`);
 try {
  const brandSession=await localSession(f.brand),creatorSession=await localSession(creator);
  for(const session of [brandSession,creatorSession]){const c=await browser.newContext({baseURL,ignoreHTTPSErrors:true});contexts.push(c);await installSession(await c.newPage(),baseURL!,session);}
  const [brandPage,creatorPage]=contexts.map(c=>c.pages()[0]);
  await brandPage.goto("/dashboard/bulk-message");
  const api=await brandPage.request.get("/api/bulk-messages");expect(api.ok()).toBeTruthy();const data=await api.json();const recipient=data.creators.find((c:{id:string})=>c.id===creator.creatorId);expect(recipient,JSON.stringify(data)).toBeTruthy();
  // Fixture creators share a channel name, so pick the recipient by its position in the list.
  const sameName=data.creators.filter((c:{name:string})=>c.name===recipient.name);
  await brandPage.getByLabel(recipient.name).nth(sameName.findIndex((c:{id:string})=>c.id===creator.creatorId)).check();
  await brandPage.getByLabel("연결할 캠페인").selectOption(campaign.id);
  await brandPage.getByLabel("메시지").fill("협업 제안을 보내드립니다");
  await expect(brandPage.getByText("1명 · 예상 1건 차감")).toBeVisible();
  await brandPage.getByRole("button",{name:"메시지 보내기"}).click();
  await expect(brandPage.getByRole("status")).toContainText("1명에게 전달");
  await expect(brandPage.getByText("협업 제안을 보내드립니다").last()).toBeVisible();
  const list=await creatorSession.db.rpc("direct_thread_list");expect(list.data?.some((t:{lastMessage?:string})=>t.lastMessage?.includes("협업 제안을 보내드립니다")&&t.lastMessage.includes(`/jobs/${campaign.id}`))).toBeTruthy();
  await brandPage.setViewportSize({width:1280,height:800});await brandPage.screenshot({path:"output/dev-a-db/evidence/bulk-messages-desktop.png",fullPage:true});
  await brandPage.setViewportSize({width:360,height:780});await brandPage.screenshot({path:"output/dev-a-db/evidence/bulk-messages-360.png",fullPage:true});
  await brandPage.setViewportSize({width:1280,height:800});await brandPage.goto("/pricing");for(const sku of ["brand_ai","bulk_message","job_post","collab_post","creator_hot","creator_ai"])await expect(brandPage.getByTestId(`pricing-${sku}`)).toBeVisible();await brandPage.screenshot({path:"output/dev-a-db/evidence/pricing-desktop.png",fullPage:true});
  await brandPage.setViewportSize({width:360,height:780});await brandPage.screenshot({path:"output/dev-a-db/evidence/pricing-360.png",fullPage:true});
 } finally {for(const c of contexts)await c.close();sql(`delete from adme_messaging.direct_threads where requester_id='${f.brand.id}' or owner_id='${f.brand.id}';delete from adme_ops.credit_uses where owner_id='${f.brand.id}';delete from public.entitlements where owner_id='${f.brand.id}';delete from public.orders where owner_id='${f.brand.id}';`);await f.cleanup();}
});
