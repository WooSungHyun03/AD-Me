import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { qaSignupConsent } from "../tests/support/consent-fixture.mjs";
import { createConfirmedLocalUser, ensureCreatorProfile, localAccounts, localRuntime, sql } from "../tests/support/local-qa.mjs";

if (process.env.ADME_LOCAL_QA !== "1" ||
    !existsSync("output/dev-a-db/.adme-generated-qa") ||
    localRuntime().DB_CONTAINER !== "supabase_db_dev-a-db") {
  throw new Error("Use the marked AD Me local QA stack");
}

const qa = localAccounts();
const accountsPath = "output/dev-a-db/demonstration-accounts.local.json";
const email = "adme-demonstration-creator@example.test";
let creatorId = sql(`select id from auth.users where email='${email}'`);
if (!creatorId) {
  const password = randomBytes(24).toString("base64url");
  const creator = await createConfirmedLocalUser(email, password, {
    ...qaSignupConsent, role: "creator", name: "가상 시연 크리에이터",
  });
  creatorId = creator.id;
  writeFileSync(accountsPath, JSON.stringify({
    brand: { email: qa.brand.email, password: qa.brand.password },
    creator: { email, password },
  }, null, 2), { mode: 0o600 });
}
const creatorProfile = ensureCreatorProfile(creatorId);
if (!creatorProfile.id) throw new Error("Missing local demonstration creator profile");
sql("select adme_release.set_demo_catalog(true,'local-fictional-demonstration-only')");
for (let number = 1; number <= 30; number++) {
  const suffix = String(number).padStart(2, "0");
  const email = `adme-demonstration-brand-${suffix}@example.test`;
  const name = `가상 광고사 ${suffix}`;
  const id = sql(`select id from auth.users where email = '${email}'`) ||
    (await createConfirmedLocalUser(email, randomBytes(24).toString("base64url"), {
      ...qaSignupConsent, role: "brand", name,
    })).id;
  sql(`
    begin;
    with fixture as (
      select i, 'presentation-202612-' || '${suffix}' || '-' || i as seed
      from generate_series(1, case when ${number} <= 10 then 4 else 3 end) i
    ), catalogue as (
      select f.*, case (f.i + ${number}) % 9
        when 0 then '뷰티' when 1 then '패션' when 2 then '테크' when 3 then '게임'
        when 4 then '피트니스' when 5 then '푸드' when 6 then '여행'
        when 7 then '라이프스타일' else '교육' end as category
      from fixture f
    ), campaigns as (
      insert into public.campaigns(owner_id, brief, status, is_demo, seed_id)
      select '${id}', jsonb_build_object('title','[시연] ' || category || ' 협업 ${suffix}-' || i,
        'product',category || ' 가상 상품', 'category',category, 'vibes',jsonb_build_array('자연스러움'),
        'format','제품 리뷰', 'platforms',jsonb_build_array('youtube'),
        'budget_krw',150000 + (${number} * i * 25000), 'target_audience','20~39세 관심 시청자',
        'goal','시연 전용 콘텐츠 리뷰 및 브랜드 인지도 확인'),
        case i when 3 then 'draft' when 4 then 'closed' else 'published' end, true, seed
      from catalogue on conflict(seed_id) do nothing returning id, seed_id, brief, status
    ), products as (
      insert into public.brand_products(owner_id,name,description)
      select '${id}', brief->>'title', '가상 광고주와 제품을 사용한 격리 시연 상품' from campaigns
      returning id,name
    )
    insert into adme_ops.job_posts(campaign_id,product_id,published_at,expires_at)
    select c.id,p.id,case when c.status <> 'draft' then now() end,
      case when c.status <> 'draft' then now()+interval '1 day' * f.i end
    from campaigns c join products p on p.name=c.brief->>'title'
    join fixture f on f.seed=c.seed_id;

    with applications as (
      insert into public.proposals (campaign_id,creator_id,brand_id,creator_user_id,kind,brief,status)
      select c.id, '${creatorProfile.id}', c.owner_id, '${creatorId}', 'application',
        '가상 크리에이터의 시연용 지원 메시지입니다.',
        case when c.seed_id like '%-2' then 'accepted' else 'pending' end
      from public.campaigns c
      where c.owner_id='${id}' and c.seed_id like 'presentation-202612-${suffix}-%'
        and c.status='published'
      on conflict(campaign_id,creator_id) do nothing
      returning id,brand_id,status
    )
    insert into public.messages(proposal_id,sender_id,body,kind,created_at)
    select a.id, m.sender, m.body, 'message', now() + m.offset_secs * interval '1 second'
    from applications a
    cross join lateral (values
      (a.brand_id, '시연용: 촬영 일정 확인 부탁드립니다.', 0),
      ('${creatorId}'::uuid, '시연용: 일정 확인했습니다.', 1)
    ) m(sender,body,offset_secs)
    where a.status='accepted';
    commit;
  `);
}

console.log(sql(`
  select json_build_object(
    'brands',(select count(*) from auth.users where email like 'adme-demonstration-brand-%@example.test'),
    'campaigns',(select count(*) from public.campaigns where seed_id like 'presentation-202612-%'),
    'applications',(select count(*) from public.proposals p join public.campaigns c on c.id=p.campaign_id where c.seed_id like 'presentation-202612-%'),
    'messages',(select count(*) from public.messages m join public.proposals p on p.id=m.proposal_id join public.campaigns c on c.id=p.campaign_id where c.seed_id like 'presentation-202612-%'));
`));
