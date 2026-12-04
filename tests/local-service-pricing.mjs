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
 const ai1=await f.brand.db.rpc("brand_recommendation_create",common);assert.equal(ai1.error?.code,"PT402","there is no free AI run: the first one needs a purchase");

 const firstCampaign=await f.campaign("무료 없이 바로 공개 불가",{status:"draft"});const firstPublish=await f.brand.db.rpc("marketplace_action",{p_action:"publish",p_campaign:firstCampaign.id,p_pitch:""});assert.equal(firstPublish.error?.message,"MARKETPLACE_CREDIT_REQUIRED","no free campaign post");

 const post=await f.creators[0].db.from("creator_collabs").insert({owner_id:f.creators[0].id,title:"무료 협업 모집 불가",description:"콘텐츠 협업을 함께 기획합니다",categories:["교육"],format:"영상",recruit_until:new Date(Date.now()+86400000*3).toISOString().slice(0,10)});assert.equal(post.error?.message,"COLLAB_CREDIT_REQUIRED","no free collaboration post");
 // HOT is no longer sold to anyone; the retired product cannot be ordered.
 for(const who of [unverifiedSession,f.creators[0]]){const order=await who.db.rpc("create_test_order",{p_sku:"creator_hot"});assert.ok(order.error,"HOT cannot be ordered");}

 const bulkOrder=await f.brand.db.rpc("create_test_order",{p_sku:"bulk_message"});assert.equal(bulkOrder.error,null,bulkOrder.error?.message);
 await service.from("orders").update({status:"paid",paid_at:new Date().toISOString(),payment_key:`local-${randomUUID()}`}).eq("id",bulkOrder.data.id);
 const {error:grantError}=await service.from("entitlements").insert({owner_id:f.brand.id,order_id:bulkOrder.data.id,sku:"bulk_message",expires_at:new Date(Date.now()+86400000*30).toISOString(),credits:50});assert.equal(grantError,null,grantError?.message);
 sql(`insert into public.user_blocks(blocker_id,blocked_id) values('${f.brand.id}','${f.creators[1].id}');`);
 const key=randomUUID();const sent=await f.brand.db.rpc("bulk_ad_message_send",{p_key:key,p_creator_refs:[creatorIds[0],creatorIds[0],creatorIds[1],"unregistered-channel"],p_body:"협업 메시지를 전달드립니다",p_campaign:null});assert.equal(sent.error,null,sent.error?.message);assert.equal(sent.data.delivered,1);assert.equal(sent.data.skipped,3);
 const balance=sql(`select credits from public.entitlements where order_id='${bulkOrder.data.id}'`);assert.equal(balance,"49","only the actually delivered recipient consumes a bulk credit");
 const replaySend=await f.brand.db.rpc("bulk_ad_message_send",{p_key:key,p_creator_refs:[creatorIds[0]],p_body:"협업 메시지를 전달드립니다",p_campaign:null});assert.equal(replaySend.data.replayed,true);assert.equal(sql(`select credits from public.entitlements where order_id='${bulkOrder.data.id}'`),"49","idempotent send replay does not charge again");
 console.log("PASS no free AI run, no free campaign/collab post, HOT purchase closed, bulk recipient skips and per-delivery idempotent credit charge");
} finally {
 if(collab)sql(`delete from public.creator_collabs where id='${collab}';`);
 const owners=[f.brand.id,f.other.id,...f.creators.map(c=>c.id),unverified.id].map(id=>`'${id}'::uuid`).join(",");
 sql(`delete from adme_messaging.direct_threads where owner_id in(${owners}) or requester_id in(${owners});delete from public.user_blocks where blocker_id in(${owners}) or blocked_id in(${owners});delete from adme_ops.credit_uses where owner_id in(${owners});delete from public.entitlements where owner_id in(${owners});delete from public.orders where owner_id in(${owners});delete from adme_release.free_service_uses where owner_id in(${owners});delete from adme_release.ai_trial_usage where owner_id in(${owners});select adme_release.set_test_billing(${before==="t"},'restore-local-service-pricing');`);
 await unverified.admin.auth.admin.deleteUser(unverified.id);await f.cleanup();
}
