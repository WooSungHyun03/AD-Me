import { test, expect } from "@playwright/test";
import { recruitmentFixture } from "../support/local-recruitment.mjs";
import { installSession, localSession } from "../support/local-session";
import { localTestEnv, sql } from "../support/local-qa.mjs";

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(localTestEnv().NEXT_PUBLIC_SUPABASE_URL ?? ""), "local Supabase only");
test("advertiser bulk message reaches registered creator and records delivery", async ({browser,baseURL})=>{
 const f=await recruitmentFixture();const creator=f.creators[0];await f.campaign("일괄 발송 캠페인");const contexts=[] as Awaited<ReturnType<typeof browser.newContext>>[];
 // Sending needs the bulk-send pass (bulk_apply) for every account.
 sql(`with o as(insert into public.orders(owner_id,sku,amount,status,payment_key) values('${f.brand.id}','bulk_apply',9900,'paid','bulk-e2e-'||gen_random_uuid()) returning id) insert into public.entitlements(owner_id,sku,order_id,expires_at,grant_reason) select '${f.brand.id}','bulk_apply',id,now()+interval'30 days','purchase' from o`);
 try {
  const brandSession=await localSession(f.brand),creatorSession=await localSession(creator);
  for(const session of [brandSession,creatorSession]){const c=await browser.newContext({baseURL,ignoreHTTPSErrors:true});contexts.push(c);await installSession(await c.newPage(),baseURL!,session);}
  const [brandPage]=contexts.map(c=>c.pages()[0]);
  // Recipients come from what the account saved.
  expect((await brandSession.db.rpc("toggle_saved_creator",{p_ref:creator.creatorId})).error).toBeNull();
  await brandPage.goto("/dashboard/bulk-message");
  await brandPage.getByRole("tab",{name:"저장한 인플루언서"}).click();
  const row=brandPage.locator(".bo-list li").first();
  await expect(row).toBeVisible();
  await row.getByRole("checkbox").check();
  await brandPage.getByLabel("메시지",{exact:false}).fill("협업 제안을 보내드립니다");
  await brandPage.getByRole("button",{name:"1곳에 일괄 발송"}).click();
  await expect(brandPage.locator(".bo-note")).toContainText("1곳에 보냈고 0곳은 보내지 못했어요");
  await expect(brandPage.getByLabel("최근 발송 기록")).toContainText("협업 제안을 보내드립니다");
  const list=await creatorSession.db.rpc("direct_thread_list");expect(list.data?.some((t:{lastMessage?:string})=>t.lastMessage?.includes("협업 제안을 보내드립니다"))).toBeTruthy();
  await brandPage.setViewportSize({width:1280,height:800});await brandPage.screenshot({path:"output/dev-a-db/evidence/bulk-messages-desktop.png",fullPage:true});
  await brandPage.setViewportSize({width:360,height:780});await brandPage.screenshot({path:"output/dev-a-db/evidence/bulk-messages-360.png",fullPage:true});
  await brandPage.setViewportSize({width:1280,height:800});await brandPage.goto("/pricing");for(const sku of ["brand_ai","bulk_message","campaign_match","bulk_apply"])await expect(brandPage.getByTestId(`pricing-${sku}`)).toBeVisible();await brandPage.screenshot({path:"output/dev-a-db/evidence/pricing-desktop.png",fullPage:true});
  await brandPage.setViewportSize({width:360,height:780});await brandPage.screenshot({path:"output/dev-a-db/evidence/pricing-360.png",fullPage:true});
 } finally {for(const c of contexts)await c.close();sql(`delete from adme_messaging.direct_threads where requester_id='${f.brand.id}' or owner_id='${f.brand.id}';delete from adme_ops.credit_uses where owner_id='${f.brand.id}';delete from public.entitlements where owner_id='${f.brand.id}';delete from public.orders where owner_id='${f.brand.id}';`);await f.cleanup();}
});
