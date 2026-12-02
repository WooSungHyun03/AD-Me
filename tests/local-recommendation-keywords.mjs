// Keyword hand-off to the recommendation request and eligibility of marked example creators. Local stack only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { qaSignupConsent } from "./support/consent-fixture.mjs";
import { localAccount, localSession } from "./support/local-session.ts";
import { localRuntime, localClient, sql } from "./support/local-qa.mjs";

localRuntime();
const admin = localClient(localRuntime().SERVICE_ROLE_KEY);
const brand = await localAccount("brand", "rec-keywords");
const made = [];
const creator = async (tag, example) => {
  const id = randomUUID();
  const email = `keyword-qa-${id}@example.test`;
  const user = await admin.auth.admin.createUser({
    id, email, email_confirm: true,
    user_metadata: { ...qaSignupConsent, role: "creator", name: tag },
    app_metadata: example ? { adme_public_example: true } : {},
  });
  assert.equal(user.error, null);
  made.push(id);
  const profile = JSON.stringify({
    name: tag, handle: "keyword_qa", bio: "검증용 가상 프로필입니다", categories: ["푸드"], vibes: ["자연스러움"], formats: ["숏폼"],
    platforms: ["youtube"], price_min_krw: 100000, price_max_krw: 200000, followers: 12000,
    metrics_source: "synthetic_demo_not_verified", is_available: true, is_demo: true, owner_consent: true, example_badge: example ? "verified" : "",
  });
  sql(`insert into public.creators(id,owner_id,published,claim_status,profile) values('user-${id}','${id}',true,'unclaimed','${profile.replaceAll("'", "''")}'::jsonb)`);
  return sql(`select adme_creator.public_reference('user-${id}')`).trim();
};
try {
  const exampleRef = await creator("예시 키워드 검증", true);
  const plainDemoRef = await creator("일반 데모 키워드 검증", false);
  const session = await localSession(brand);
  const request = (refs, keywords) =>
    session.db.rpc("brand_recommendation_create", {
      p_refs: refs, p_channels: [], p_category: "음식", p_budget: 100000000, p_category_policy: "hard",
      p_budget_policy: "soft", p_format: "", p_preferences: [], p_keywords: keywords,
    });
  // Ordinary demo fixtures are never recommended; marked example creators are.
  const refused = await request([plainDemoRef], {});
  assert.ok(refused.error, "plain demo creator has no eligible candidates");
  const ok = await request([exampleRef], { [exampleRef]: ["운동", "단백질", "x1y", "추가단어", "ignored"] });
  assert.equal(ok.error, null, ok.error?.message);
  const source = JSON.parse(sql(`select source::text from adme_brand_recommendations.requests where id='${ok.data}'`));
  const candidate = source.candidates[0];
  assert.equal(candidate.id, exampleRef);
  assert.ok(candidate.categories.includes("운동") && candidate.categories.includes("단백질"), "matched words reach the model input: " + JSON.stringify(candidate));
  assert.deepEqual(candidate.categories, ["푸드", "운동", "단백질"], "unsafe or surplus words are dropped and the first words keep their order");
  // The old 8-argument call still works.
  const legacy = await session.db.rpc("brand_recommendation_create", {
    p_refs: [exampleRef], p_channels: [], p_category: "음식", p_budget: 100000000, p_category_policy: "hard", p_budget_policy: "soft", p_format: "", p_preferences: [],
  });
  assert.equal(legacy.error, null, legacy.error?.message);
  console.log("PASS recommendation keywords: example creators eligible, plain demos refused, only safe words forwarded, legacy call intact");
} finally {
  sql(`delete from adme_brand_recommendations.requests where owner_id='${brand.id}'; delete from adme_ops.jobs where owner_id='${brand.id}'`);
  for (const id of made) {
    sql(`delete from public.creators where owner_id='${id}'`);
    await admin.auth.admin.deleteUser(id);
  }
  sql(`delete from public.brand_profiles where owner_id='${brand.id}'; delete from adme_release.ai_trial_usage where owner_id='${brand.id}'; delete from public.entitlements where owner_id='${brand.id}'; delete from public.orders where owner_id='${brand.id}'`);
  await brand.admin.auth.admin.deleteUser(brand.id);
}
