import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { recruitmentFixture } from "./support/local-recruitment.mjs";
import { localRuntime, localClient, sql } from "./support/local-qa.mjs";

localRuntime();
const f = await recruitmentFixture();
const { brand, other, creators } = f;
const service = localClient(localRuntime().SERVICE_ROLE_KEY);
let campaign, collab, thread;
try {
  campaign = await f.campaign("지원 첨부 권한", { job: true });
  const creator = creators[0];
  const proposal = await service.from("proposals").insert({ campaign_id: campaign.id, creator_id: creator.creatorId, brand_id: brand.id, creator_user_id: creator.id, kind: "application", brief: "지원서 첨부 파일의 참여자 권한을 확인합니다" }).select("id,channel_snapshot").single();
  assert.equal(proposal.error, null, proposal.error?.message);
  assert.equal(proposal.data.channel_snapshot.verified, true, "application captures the applicant's verified channel");
  const appFile = randomUUID(), appPath = `applications/${campaign.id}/${creator.id}/${appFile}.pdf`;
  await service.from("application_files").insert({ id: appFile, uploader_id: creator.id, campaign_id: campaign.id, proposal_id: proposal.data.id, path: appPath, original_name: "brief.pdf", mime: "application/pdf", size_bytes: 1024 });
  assert.ok((await brand.db.from("application_files").select("id").eq("id", appFile).maybeSingle()).data, "campaign owner can read application file");
  assert.equal((await other.db.from("application_files").select("id").eq("id", appFile).maybeSingle()).data, null, "nonparticipant cannot read application file");
  const notOwner = await other.db.rpc("application_attach_files", { p_proposal: proposal.data.id, p_files: [appFile] });
  assert.equal(notOwner.error?.code, "42501", "other account cannot attach the applicant's files");

  const owner = creators[1];
  const post = await owner.db.from("creator_collabs").insert({ owner_id: owner.id, title: "함께 만들 영상 모집", description: "함께 영상을 기획하고 제작합니다", categories: ["교육"], format: "숏폼", recruit_until: new Date(Date.now()+86400000*3).toISOString().slice(0,10) }).select("id").single();
  assert.equal(post.error, null, post.error?.message); collab = post.data.id;
  const started = await brand.db.rpc("direct_thread_start", { p_context: "collab", p_context_id: collab });
  assert.equal(started.error, null, started.error?.message); thread = started.data;
  const message = await brand.db.rpc("direct_message_send", { p_thread: thread, p_key: randomUUID(), p_body: "첨부 파일을 함께 확인해주세요" });
  assert.equal(message.error, null, message.error?.message);
  const chatFile = randomUUID();
  await service.from("conversation_files").insert({ id: chatFile, uploader_id: brand.id, thread_id: thread, message_id: message.data, path: `messages/${thread}/${brand.id}/${chatFile}.png`, original_name: "sample.png", mime: "image/png", size_bytes: 2048 });
  assert.ok((await owner.db.from("conversation_files").select("id").eq("id", chatFile).maybeSingle()).data, "thread participant can read attachment");
  assert.equal((await other.db.from("conversation_files").select("id").eq("id", chatFile).maybeSingle()).data, null, "third party cannot read chat attachment");
  const page = await brand.db.rpc("direct_thread_page", { p_thread: thread });
  assert.equal(page.data.thread.otherName, "가상 모집 QA 채널");
  console.log("PASS application and chat file RLS, uploader-only association, and creator chat identity");
} finally {
  if (thread) sql(`delete from adme_messaging.direct_threads where id='${thread}';`);
  if (collab) sql(`delete from public.creator_collabs where id='${collab}';`);
  if (campaign) sql(`delete from public.proposals where campaign_id='${campaign.id}'; delete from public.campaigns where id='${campaign.id}';`);
  sql(`delete from public.brand_profiles where owner_id='${brand.id}';`);
  await f.cleanup();
}
