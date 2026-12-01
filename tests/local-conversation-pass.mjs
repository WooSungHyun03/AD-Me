// Isolated database check of the conversation pass: allowance, consumption, replay safety.
import assert from "node:assert/strict";
import { recruitmentFixture } from "./support/local-recruitment.mjs";
import { sql } from "./support/local-qa.mjs";
const f = await recruitmentFixture();
const brand = f.brand.id;
const open = (job, creator) =>
  f.brand.db.rpc("create_creator_proposal", {
    p_campaign: job.id,
    p_creator: creator.creatorId,
    p_kind: "proposal",
    p_brief: "가상 협업 대화를 여는 제안입니다",
  });
const credits = () =>
  sql(
    `select coalesce(sum(credits),0) from public.entitlements where owner_id='${brand}' and sku='chat_pass'`,
  );
try {
  // 20 earlier conversations inside the window use up the free allowance.
  const used = await f.campaign("기존 대화 20건", { job: false });
  sql(`with made as (
     insert into public.campaigns(owner_id,brief,status)
     select '${brand}',brief,'published' from public.campaigns,generate_series(1,20) where id='${used.id}' returning id)
   insert into public.proposals(campaign_id,creator_id,brand_id,creator_user_id,brief,kind,created_at)
   select id,'${f.creators[0].creatorId}','${brand}','${f.creators[0].id}','이전에 시작한 협업 대화입니다','proposal',now()-interval'5 days' from made`);
  sql("select adme_release.set_test_billing(true,'local-conversation-pass')");
  const job = await f.campaign("새 대화", { job: false });
  const denied = await open(job, f.creators[1]);
  assert.equal(denied.error?.message, "MARKETPLACE_CREDIT_REQUIRED");
  // A pass is only usable when it comes from a paid order, like the other marketplace passes.
  sql(`with o as (insert into public.orders(owner_id,sku,amount,status,payment_key)
     values('${brand}','chat_pass',29000,'paid','local-fixture-'||gen_random_uuid()) returning id)
   insert into public.entitlements(owner_id,sku,order_id,expires_at,credits)
   select '${brand}','chat_pass',id,now()+interval'30 days',2 from o`);
  const first = await open(job, f.creators[1]);
  assert.equal(first.error, null, first.error?.message);
  assert.equal(credits(), "1");
  // A rejected duplicate rolls the whole transaction back: nothing is charged twice.
  assert.ok((await open(job, f.creators[1])).error);
  assert.equal(credits(), "1");
  // Replies never consume.
  const reply = await f.brand.db.rpc("conversation_send", {
    p_proposal: first.data,
    p_key: crypto.randomUUID(),
    p_body: "답장은 차감하지 않습니다",
    p_kind: "message",
    p_url: null,
  });
  assert.equal(reply.error, null, reply.error?.message);
  assert.equal(credits(), "1");
  console.log(
    "PASS conversation pass: allowance 20, denied without a pass, one credit per new conversation, no charge on duplicate or reply",
  );
} finally {
  sql(`delete from adme_ops.credit_uses where owner_id='${brand}';delete from public.entitlements where owner_id='${brand}';
   delete from public.orders where owner_id='${brand}';
   delete from public.messages where proposal_id in(select id from public.proposals where brand_id='${brand}');
   delete from public.proposals where brand_id='${brand}';delete from public.campaigns where owner_id='${brand}';`);
  await f.cleanup();
}
