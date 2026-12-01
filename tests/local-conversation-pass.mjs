// Isolated database check that conversations are free: no allowance, no pass consumption.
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
const charges = () =>
  sql(`select count(*) from adme_ops.credit_uses where owner_id='${brand}' and sku='chat_pass'`);
try {
  // More earlier conversations than the retired free allowance ever covered.
  const used = await f.campaign("기존 대화 20건", { job: false });
  sql(`with made as (
     insert into public.campaigns(owner_id,brief,status)
     select '${brand}',brief,'published' from public.campaigns,generate_series(1,20) where id='${used.id}' returning id)
   insert into public.proposals(campaign_id,creator_id,brand_id,creator_user_id,brief,kind,created_at)
   select id,'${f.creators[0].creatorId}','${brand}','${f.creators[0].id}','이전에 시작한 협업 대화입니다','proposal',now()-interval'5 days' from made`);
  const job = await f.campaign("새 대화", { job: false });
  sql("select adme_release.set_test_billing(true,'local-conversation-free')");
  const first = await open(job, f.creators[1]);
  assert.equal(first.error, null, first.error?.message);
  assert.ok((await open(job, f.creators[1])).error, "duplicate proposal is rejected");
  const reply = await f.brand.db.rpc("conversation_send", {
    p_proposal: first.data,
    p_key: crypto.randomUUID(),
    p_body: "답장은 차감하지 않습니다",
    p_kind: "message",
    p_url: null,
  });
  assert.equal(reply.error, null, reply.error?.message);
  assert.equal(charges(), "0");
  assert.equal(
    (await f.brand.db.rpc("create_test_order", { p_sku: "chat_pass" })).error?.message,
    "PRODUCT_NOT_AVAILABLE",
    "the retired conversation pass is no longer sold",
  );
  console.log("PASS conversations are free: no allowance, no charge, retired pass not sold");
} finally {
  sql(`delete from adme_ops.credit_uses where owner_id='${brand}';delete from public.entitlements where owner_id='${brand}';
   delete from public.orders where owner_id='${brand}';
   delete from public.messages where proposal_id in(select id from public.proposals where brand_id='${brand}');
   delete from public.proposals where brand_id='${brand}';delete from public.campaigns where owner_id='${brand}';`);
  await f.cleanup();
}
