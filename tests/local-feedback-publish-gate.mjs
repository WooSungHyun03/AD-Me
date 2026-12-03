import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { localAccount } from "./support/local-session.ts";
import { sql } from "./support/local-qa.mjs";

const noProfile = await localAccount("brand", "campaign-gate-no-profile");
const legacy = await localAccount("brand", "campaign-gate-legacy-row");
const direct = randomUUID(), draft = randomUUID(), legacyPublished = randomUUID();
const brief = `'{"title":"격리 공개 경계 확인","product":"가상 항목","category":"교육","vibes":["자연스러움"],"format":"영상","budget_krw":100000,"target_audience":"성인","goal":"캠페인 게이트 검증","platforms":["youtube"]}'::jsonb`;
try {
  // Brand fixtures come with a registered advertiser; remove it to exercise the gate.
  sql(`delete from public.brand_profiles where owner_id in('${noProfile.id}','${legacy.id}');`);
  const rejection = `do $do$ begin begin insert into public.campaigns(id,owner_id,brief,status,is_demo) values('${direct}','${noProfile.id}',${brief},'published',false); raise exception 'ASSERT_GATE_ALLOWED'; exception when check_violation then if sqlerrm not like '%ADVERTISER_PROFILE_REQUIRED%' then raise; end if; end; end $do$;`;
  sql(rejection);
  sql(`insert into public.campaigns(id,owner_id,brief,status,is_demo) values('${draft}','${noProfile.id}',${brief},'draft',false);`);
  sql(`do $do$ begin begin update public.campaigns set status='published' where id='${draft}'; raise exception 'ASSERT_GATE_ALLOWED'; exception when check_violation then if sqlerrm not like '%ADVERTISER_PROFILE_REQUIRED%' then raise; end if; end; end $do$;`);
  sql(`insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published) values('${noProfile.id}','등록 광고사','교육','공개 캠페인 검증용',true) on conflict(owner_id) do update set brand_name=excluded.brand_name,industry=excluded.industry,introduction=excluded.introduction,published=excluded.published; update public.campaigns set status='published' where id='${draft}';`);
  const published = sql(`select status from public.campaigns where id='${draft}';`).trim();
  assert.equal(published, "published");
  sql(`alter table public.campaigns disable trigger campaign_advertiser_required; insert into public.campaigns(id,owner_id,brief,status,is_demo) values('${legacyPublished}','${legacy.id}',${brief},'published',false); alter table public.campaigns enable trigger campaign_advertiser_required;`);
  const board = JSON.parse(sql(`select adme_ops.marketplace_board()::text;`).trim());
  assert.equal(board.some((row) => row.id === legacyPublished), false, "legacy ownerless published rows are hidden from public directory");
  assert.equal(board.some((row) => row.id === draft), true, "registered advertiser campaign is visible");
  // A campaign created from the campaign form (no board post) stays readable by signed-out visitors.
  assert.equal(sql(`select adme_ops.marketplace_visible('${draft}')`).trim(), "t");
  assert.equal(sql(`select adme_ops.marketplace_visible('${legacyPublished}')`).trim(), "f");
  console.log("PASS campaign advertiser publish gate (insert/update), legacy public hiding, registered listing");
} finally {
  sql(`delete from public.campaigns where id in('${draft}','${legacyPublished}');`);
  await noProfile.admin.auth.admin.deleteUser(noProfile.id);
  await legacy.admin.auth.admin.deleteUser(legacy.id);
}
