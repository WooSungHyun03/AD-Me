// Isolated participant, replay, block, showcase and combined allowance checks.
import assert from "node:assert/strict";
import { recruitmentFixture } from "./support/local-recruitment.mjs";
import { sql } from "./support/local-qa.mjs";
import { enableLocalConsent } from "./support/consent-fixture.mjs";
enableLocalConsent();
sql(
  `do $do$ begin if not exists(select 1 from adme_ops.source_runtime_policies where provider='youtube' and enabled) then insert into adme_ops.source_runtime_policies(version,provider,enabled,cache_seconds,job_seconds,tombstone_seconds,daily_units,max_attempts,review_ref) values('local-direct-chat-fixture','youtube',true,3600,3600,3600,1000,3,'LOCAL QA ONLY'); end if; end $do$;`,
);
const f = await recruitmentFixture(),
  { brand, other, creators } = f;
let collabId, showcaseId, billingBefore;
const direct = (
  account,
  thread,
  key = crypto.randomUUID(),
  body = "안녕하세요, 협업을 문의드립니다",
) =>
  account.db.rpc("direct_message_send", {
    p_thread: thread,
    p_key: key,
    p_body: body,
  });
try {
  const owner = creators[0],
    outsider = creators[1],
    target = creators[2];
  const made = await owner.db
    .from("creator_collabs")
    .insert({
      owner_id: owner.id,
      title: "함께할 영상 제작자 모집",
      description: "서로의 채널에서 함께할 콘텐츠를 제작합니다",
      categories: ["교육"],
      format: "숏폼",
      recruit_until: new Date(Date.now() + 86400000 * 4)
        .toISOString()
        .slice(0, 10),
    })
    .select("id")
    .single();
  assert.equal(made.error, null, made.error?.message);
  collabId = made.data.id;
  const deniedEdit = await outsider.db
    .from("creator_collabs")
    .update({ title: "바꿀 수 없어야 합니다" })
    .eq("id", collabId)
    .select("id");
  assert.equal(deniedEdit.error, null);
  assert.equal(deniedEdit.data.length, 0, "only the owner may edit");
  const started = await brand.db.rpc("direct_thread_start", {
    p_context: "collab",
    p_context_id: collabId,
  });
  assert.equal(started.error, null, started.error?.message);
  const thread = started.data;
  assert.equal(
    (
      await brand.db.rpc("direct_thread_start", {
        p_context: "collab",
        p_context_id: collabId,
      })
    ).data,
    thread,
    "thread start is idempotent",
  );
  const key = crypto.randomUUID(),
    first = await direct(brand, thread, key, "협업에 관심 있어요");
  assert.equal(first.error, null, first.error?.message);
  assert.equal(
    (await direct(brand, thread, key, "협업에 관심 있어요")).data,
    first.data,
    "send replay returns the original message",
  );
  const outsiderRead = await outsider.db.rpc("direct_thread_page", {
    p_thread: thread,
  });
  assert.equal(outsiderRead.error?.code, "42501", "third party cannot read");
  const outsiderSend = await direct(outsider, thread);
  assert.equal(outsiderSend.error?.code, "42501", "third party cannot write");
  const reply = await direct(
    owner,
    thread,
    crypto.randomUUID(),
    "문의 확인했습니다",
  );
  assert.equal(reply.error, null, reply.error?.message);
  const page = await owner.db.rpc("direct_thread_page", { p_thread: thread });
  assert.equal(page.error, null, page.error?.message);
  assert.equal(page.data.items.length, 2);
  await sql(
    `insert into public.user_blocks(blocker_id,blocked_id) values('${owner.id}','${brand.id}')`,
  );
  const blocked = await direct(brand, thread);
  assert.equal(
    blocked.error?.message,
    "blocked",
    "blocked thread must refuse send",
  );
  sql(
    `delete from public.user_blocks where blocker_id='${owner.id}' and blocked_id='${brand.id}'`,
  );
  const showcase = await f.campaign("example showcase", { job: true });
  sql(
    `update public.campaigns set is_demo=true,seed_id='public-example-local-${Date.now()}' where id='${showcase.id}'; insert into adme_ops.campaign_showcases(campaign_id,advertiser_name,brief,story,image_key,recruit_until) values('${showcase.id}','협업 브랜드','${JSON.stringify(showcase.brief).replaceAll("'", "''")}','{}','beauty',now()+interval'2 days')`,
  );
  showcaseId = showcase.id;
  const exampleStart = await target.db.rpc("direct_thread_start", {
    p_context: "campaign",
    p_context_id: showcaseId,
  });
  assert.equal(
    exampleStart.error,
    null,
    exampleStart.error?.message,
    "open showcase campaign is chat eligible",
  );
  assert.equal(
    (
      await target.db.rpc("direct_message_send", {
        p_thread: exampleStart.data,
        p_key: crypto.randomUUID(),
        p_body: "캠페인 문의를 남깁니다",
      })
    ).error,
    null,
  );
  // Brands share the same free-window count across proposal and creator-context starts.
  billingBefore = sql("select enabled from adme_release.billing_boundary");
  sql("select adme_release.set_test_billing(true,'local-direct-chat-pass')");
  const passOwner = target,
    publicCreatorRef = sql(
      `select adme_creator.public_reference('${target.creatorId}')`,
    );
  assert.ok(publicCreatorRef);
  const previous = await f.campaign("prior proposal", { job: true });
  const existing = await brand.db.rpc("create_creator_proposal", {
    p_campaign: previous.id,
    p_creator: passOwner.creatorId,
    p_kind: "proposal",
    p_brief: "기존 채널 협업을 제안합니다",
  });
  assert.equal(existing.error, null, existing.error?.message);
  sql(
    `insert into adme_messaging.direct_threads(context,context_id,owner_id,requester_id,created_at) select 'creator','prior-'||g,'${passOwner.id}','${brand.id}',now()-interval'2 days' from generate_series(1,19)g`,
  );
  const call = await brand.db.rpc("direct_thread_start", {
    p_context: "creator",
    p_context_id: publicCreatorRef,
  });
  assert.equal(
    call.error?.message,
    "MARKETPLACE_CREDIT_REQUIRED",
    "brand proposal and direct creator threads share 20 free conversation limit",
  );
  sql(
    `with o as(insert into public.orders(owner_id,sku,amount,status,payment_key) values('${brand.id}','chat_pass',29000,'paid','direct-chat-'||gen_random_uuid()) returning id) insert into public.entitlements(owner_id,sku,order_id,expires_at,credits) select '${brand.id}','chat_pass',id,now()+interval'30 days',2 from o`,
  );
  const charged = await brand.db.rpc("direct_thread_start", {
    p_context: "creator",
    p_context_id: publicCreatorRef,
  });
  assert.equal(charged.error, null, charged.error?.message);
  assert.equal(
    sql(
      `select credits from public.entitlements where owner_id='${brand.id}' and sku='chat_pass'`,
    ),
    "1",
  );
  assert.equal(
    (
      await brand.db.rpc("direct_thread_start", {
        p_context: "creator",
        p_context_id: publicCreatorRef,
      })
    ).data,
    charged.data,
  );
  assert.equal(
    sql(
      `select credits from public.entitlements where owner_id='${brand.id}' and sku='chat_pass'`,
    ),
    "1",
    "duplicate start does not charge twice",
  );
  sql(
    `select adme_release.set_test_billing(${billingBefore === "t"},'restore-direct-chat-pass')`,
  );
  billingBefore = null;
  const ownerDeleted = await owner.db
    .from("creator_collabs")
    .delete()
    .eq("id", collabId)
    .select("id")
    .single();
  assert.equal(ownerDeleted.error, null, ownerDeleted.error?.message);
  collabId = null;
  console.log(
    "PASS direct chat: participant reads/writes, idempotent start/send, block denial, open showcase and combined pass gate",
  );
} finally {
  if (collabId)
    sql(
      `delete from adme_messaging.direct_threads where context='collab' and context_id='${collabId}';delete from public.creator_collabs where id='${collabId}'`,
    );
  if (showcaseId)
    sql(
      `delete from adme_messaging.direct_threads where context='campaign' and context_id='${showcaseId}';delete from adme_ops.campaign_showcases where campaign_id='${showcaseId}';update public.campaigns set is_demo=false,seed_id=null where id='${showcaseId}'`,
    );
  if (billingBefore !== null)
    sql(
      `select adme_release.set_test_billing(${billingBefore === "t"},'restore-direct-chat-pass-cleanup')`,
    );
  sql(
    `delete from adme_ops.credit_uses where owner_id='${brand.id}';delete from public.entitlements where owner_id='${brand.id}';delete from public.orders where owner_id='${brand.id}';`,
  );
  sql(
    `delete from adme_messaging.direct_threads where requester_id in('${brand.id}','${other.id}','${creators[0].id}','${creators[1].id}','${creators[2].id}') or owner_id in('${brand.id}','${other.id}','${creators[0].id}','${creators[1].id}','${creators[2].id}');`,
  );
  try {
    await f.cleanup();
  } catch (error) {
    console.error("QA account cleanup failed", error);
  }
}
