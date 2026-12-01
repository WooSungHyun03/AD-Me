import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { recruitmentFixture } from "./support/local-recruitment.mjs";
import { localAccount, localSession } from "./support/local-session.ts";
import { localRuntime, localClient, sql } from "./support/local-qa.mjs";

localRuntime();
const f=await recruitmentFixture(), service=localClient(localRuntime().SERVICE_ROLE_KEY), before=sql("select enabled from adme_release.billing_boundary");
let collab;const unverified=await localAccount("creator","pricing-hot-unverified"),unverifiedSession=await localSession(unverified);
try {
 sql("select adme_release.set_test_billing(true,'local-service-pricing');");
 const creatorIds=f.creators.map(c=>sql(`select id from public.creators where owner_id='${c.id}' order by id limit 1`).trim());
 assert.ok(creatorIds.every(Boolean));
 const common={p_refs:[creatorIds[0]],p_channels:[],p_category:"뷰티·패션",p_budget:1000000,p_category_policy:"soft",p_budget_policy:"soft",p_format:"",p_preferences:[]};
 const ai1=await f.brand.db.rpc("brand_recommendation_create",common);assert.equal(ai1.error,null,ai1.error?.message);
 const replay=await f.brand.db.rpc("brand_recommendation_create",common);assert.equal(replay.data,ai1.data,"identical AI enqueue replays reuse the same job");
 for(const prefs of [["자연스러움"],["친근함"]]){const next=await f.brand.db.rpc("brand_recommendation_create",{...common,p_preferences:prefs});assert.equal(next.error,null,next.error?.message);}
 assert.equal(sql(`select used_runs from adme_release.ai_trial_usage where owner_id='${f.brand.id}' and sku='brand_ai'`),"3");
 const fourth=await f.brand.db.rpc("brand_recommendation_create",{...common,p_preferences:["전문성"]});assert.equal(fourth.error?.code,"PT402","fourth brand AI run needs an active paid entitlement");

 const firstCampaign=await f.campaign("첫 무료 캠페인 공개",{viaBoard:true});assert.ok(firstCampaign.id);
 const extraCampaign=await f.campaign("추가 캠페인 유료 전환",{status:"draft"});
 const publishAgain=await f.brand.db.rpc("marketplace_action",{p_action:"publish",p_campaign:extraCampaign.id,p_pitch:""});assert.equal(publishAgain.error?.message,"MARKETPLACE_CREDIT_REQUIRED");

 const post=await f.creators[0].db.from("creator_collabs").insert({owner_id:f.creators[0].id,title:"첫 무료 협업 모집",description:"콘텐츠 협업을 함께 기획합니다",categories:["교육"],format:"영상",recruit_until:new Date(Date.now()+86400000*3).toISOString().slice(0,10)}).select("id").single();assert.equal(post.error,null,post.error?.message);collab=post.data.id;
 const secondPost=await f.creators[0].db.from("creator_collabs").insert({owner_id:f.creators[0].id,title:"추가 협업 모집",description:"다음 콘텐츠를 기획합니다",categories:["교육"],format:"영상",recruit_until:new Date(Date.now()+86400000*3).toISOString().slice(0,10)});assert.equal(secondPost.error?.message,"COLLAB_CREDIT_REQUIRED");
 assert.equal((await unverifiedSession.db.rpc("create_test_order",{p_sku:"creator_hot"})).error?.code,"42501","unverified creator cannot purchase HOT");
 const hotOrder=await f.creators[0].db.rpc("create_test_order",{p_sku:"creator_hot"});assert.equal(hotOrder.error,null,hotOrder.error?.message);

 const bulkOrder=await f.brand.db.rpc("create_test_order",{p_sku:"bulk_message"});assert.equal(bulkOrder.error,null,bulkOrder.error?.message);
 await service.from("orders").update({status:"paid",paid_at:new Date().toISOString(),payment_key:`local-${randomUUID()}`}).eq("id",bulkOrder.data.id);
 const {error:grantError}=await service.from("entitlements").insert({owner_id:f.brand.id,order_id:bulkOrder.data.id,sku:"bulk_message",expires_at:new Date(Date.now()+86400000*30).toISOString(),credits:50});assert.equal(grantError,null,grantError?.message);
 sql(`insert into public.user_blocks(blocker_id,blocked_id) values('${f.brand.id}','${f.creators[1].id}');`);
 const key=randomUUID();const sent=await f.brand.db.rpc("bulk_ad_message_send",{p_key:key,p_creator_refs:[creatorIds[0],creatorIds[0],creatorIds[1],"unregistered-channel"],p_body:"협업 메시지를 전달드립니다",p_campaign:null});assert.equal(sent.error,null,sent.error?.message);assert.equal(sent.data.delivered,1);assert.equal(sent.data.skipped,3);
 const balance=sql(`select credits from public.entitlements where order_id='${bulkOrder.data.id}'`);assert.equal(balance,"49","only the actually delivered recipient consumes a bulk credit");
 const replaySend=await f.brand.db.rpc("bulk_ad_message_send",{p_key:key,p_creator_refs:[creatorIds[0]],p_body:"협업 메시지를 전달드립니다",p_campaign:null});assert.equal(replaySend.data.replayed,true);assert.equal(sql(`select credits from public.entitlements where order_id='${bulkOrder.data.id}'`),"49","idempotent send replay does not charge again");
 console.log("PASS AI three-run limit and replay, monthly campaign/collab allowance, HOT verified-owner gate, bulk recipient skips and per-delivery idempotent credit charge");
} finally {
 if(collab)sql(`delete from public.creator_collabs where id='${collab}';`);
 const owners=[f.brand.id,f.other.id,...f.creators.map(c=>c.id),unverified.id].map(id=>`'${id}'::uuid`).join(",");
 sql(`delete from adme_messaging.direct_threads where owner_id in(${owners}) or requester_id in(${owners});delete from public.user_blocks where blocker_id in(${owners}) or blocked_id in(${owners});delete from adme_ops.credit_uses where owner_id in(${owners});delete from public.entitlements where owner_id in(${owners});delete from public.orders where owner_id in(${owners});delete from adme_release.free_service_uses where owner_id in(${owners});delete from adme_release.ai_trial_usage where owner_id in(${owners});select adme_release.set_test_billing(${before==="t"},'restore-local-service-pricing');`);
 await unverified.admin.auth.admin.deleteUser(unverified.id);await f.cleanup();
}
