// Presentation directory fill against 30 marked example accounts, as hosted. Disposable local stack only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { localRuntime, localClient, sql, createConfirmedLocalUser } from "./support/local-qa.mjs";
import { qaSignupConsent, enableLocalConsent } from "./support/consent-fixture.mjs";

localRuntime();
enableLocalConsent();
const admin = localClient(localRuntime().SERVICE_ROLE_KEY),
  anon = localClient(),
  users = [],
  tag = "demo-directory-" + randomUUID().slice(0, 8);
const demoBoundary = sql("select demo_enabled from adme_release.catalog_boundary where singleton");
const ids = () => `'${users.join("','")}'`;
try {
  assert.equal(sql("select count(*) from adme_ops.campaign_showcases"), "0", "run on a freshly reset stack");
  sql("select adme_release.set_demo_catalog(false,'local-demo-directory');");
  for (let n = 1; n <= 30; n++) {
    const user = await createConfirmedLocalUser(`${tag}-${n}@example.test`, randomUUID() + "Aa!", {
      ...qaSignupConsent,
      role: "brand",
      name: `AD Me 가상 광고사 ${String(n).padStart(2, "0")}`,
    });
    users.push(user.id);
    assert.equal((await admin.auth.admin.updateUserById(user.id, { app_metadata: { adme_public_example: true } })).error, null);
    sql(`insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published)
      values('${user.id}','가상 예시 광고주 ${n}','시연','가상 QA 공개 브랜드입니다',true) on conflict(owner_id) do update set published=true;
      insert into public.brand_products(owner_id,name,description) values('${user.id}','가상 시연 상품','격리 QA 전용 상품입니다');
      insert into public.campaigns(owner_id,seed_id,brief,status,is_demo)
      select '${user.id}','public-example-${tag}-${n}',jsonb_build_object('title','예시 캠페인 ${n}','product','예시 상품','category','교육','vibes',jsonb_build_array('자연스러움'),'format','숏폼','platforms',jsonb_build_array('youtube'),'budget_krw',500000,'target_audience','성인','goal','예시 목표','status','closed'),'closed',true;
      insert into adme_ops.job_posts(campaign_id,product_id) select c.id,p.id from public.campaigns c join public.brand_products p on p.owner_id=c.owner_id where c.owner_id='${user.id}';`);
  }
  assert.equal(sql("select adme_ops.seed_campaign_showcases()"), "8");

  assert.deepEqual(JSON.parse(sql("select adme_ops.publish_demo_directory()")), { advertisers: 12, posts: 10 });
  assert.equal(sql("select adme_ops.publish_demo_creators()"), "10");
  // On the stack the migrations ran before these accounts existed; hosted data already has them, so apply the profile content now.
  const profiles = readFileSync("supabase/migrations/20261202900003_creator_profiles_and_hot_removal.sql", "utf8");
  sql(profiles.slice(profiles.indexOf("do $do$\ndeclare r record; cid text;"), profiles.lastIndexOf("end $do$;") + "end $do$;".length));
  assert.deepEqual(JSON.parse(sql("select adme_ops.publish_demo_directory()")), { advertisers: 0, posts: 0 }, "idempotent");
  assert.equal(sql("select adme_ops.publish_demo_creators()"), "0", "idempotent");

  assert.equal(sql(`select count(*) from adme_ops.campaign_showcases`), "20");
  assert.equal(sql(`select count(*) from public.profiles where id in(${ids()}) and role='brand'`), "20");
  assert.equal(sql(`select count(*) from public.profiles where id in(${ids()}) and role='creator'`), "10");
  assert.equal(
    sql(`select count(*) from public.profiles p join public.brand_profiles b on b.owner_id=p.id where p.id in(${ids()}) and p.role='brand' and p.name<>b.brand_name`),
    "0",
    "chat names match advertiser names",
  );

  const jobs = await anon.rpc("campaign_directory_page", { p_filters: {}, p_limit: 50 });
  assert.equal(jobs.error, null, jobs.error?.message);
  assert.equal(jobs.data.items.filter((x) => x.is_example && x.accepting).length, 20);
  assert.equal(new Set(jobs.data.items.filter((x) => x.is_example).map((x) => x.image_key)).size, 20);
  const brands = await anon.rpc("brand_directory_page", { p_filters: {}, p_limit: 50 });
  assert.equal(brands.error, null, brands.error?.message);
  assert.equal(brands.data.items.filter((x) => x.isExample).length, 20);
  const collabs = await anon.from("creator_collabs").select("id,title").eq("status", "open");
  assert.equal(collabs.error, null, collabs.error?.message);
  assert.equal(collabs.data.length, 10);

  const filters = { query: "", categories: [], platforms: [], tags: [], minPrice: "", maxPrice: "", minFollowers: "", maxFollowers: "", available: false, sort: "name" };
  const catalog = await anon.rpc("creator_filter_page", { p_filters: filters, p_cursor: null, p_limit: 50, p_demo: false });
  assert.equal(catalog.error, null, catalog.error?.message);
  const examples = catalog.data.items.filter((x) => x.is_demo);
  assert.equal(examples.length, 10, "example creators are listed while the fixture catalogue is off");
  assert.ok(examples.every((x) => x.is_demo === true), "labelled as examples");
  const badges = await anon.rpc("creator_service_badges", { p_creator_refs: examples.map((x) => x.seed_id) });
  assert.equal(badges.error, null, badges.error?.message);
  assert.deepEqual(Object.keys(badges.data).sort(), examples.map((x) => x.seed_id).sort(), "badges are keyed by the listed reference");
  const values = Object.values(badges.data);
  assert.equal(values.filter((x) => x.verified).length, 7);
  assert.ok(values.every((x) => !("hot" in x)), "HOT is no longer a badge");
  // Verified creators are projected for the top of the channel list.
  const featured = await anon.rpc("featured_creators", { p_limit: 24 });
  assert.equal(featured.error, null, featured.error?.message);
  assert.equal(featured.data.filter((x) => x.creator.is_demo).length, 7);
  assert.ok(featured.data.every((x) => !("hot" in x)));
  // Every example creator has the full profile content a real creator page has.
  for (const item of examples) {
    const profile = await anon.rpc("example_creator_profile", { p_ref: item.seed_id });
    assert.equal(profile.error, null, profile.error?.message);
    assert.ok(profile.data.headline && profile.data.intro.length && profile.data.strengths.length && profile.data.contents.length && profile.data.rates.length, `profile content for ${item.name}`);
    assert.ok(profile.data.stats.subscribers > 0);
    assert.ok(item.followers > 0, "example follower figures are shown (labelled as examples)");
  }
  assert.equal(sql(`select count(*) from adme_ops.channel_claims where owner_id in(${ids()})`), "0", "no fabricated ownership records");
  assert.equal(sql(`select count(*) from public.orders where owner_id in(${ids()})`), "0", "no fabricated purchases");
  console.log("PASS demo directory: 20 advertisers/campaigns, 10 collaboration calls, 10 example creators (7 verified, full profiles), idempotent, no fabricated records");
} finally {
  sql(`select adme_release.set_demo_catalog(${demoBoundary === "t"},'restore-local-demo-directory');`);
}
