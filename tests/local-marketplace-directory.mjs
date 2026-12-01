// Actual full-DB search beyond the old 180-row window; no provider or production writes.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  localRuntime,
  localClient,
  sql,
  createConfirmedLocalUser,
} from "./support/local-qa.mjs";
import {
  qaSignupConsent,
  enableLocalConsent,
} from "./support/consent-fixture.mjs";
localRuntime();
enableLocalConsent();
const admin = localClient(localRuntime().SERVICE_ROLE_KEY),
  users = [],
  tag = "R005" + randomUUID().replaceAll("-", "").slice(0, 12);
const anon = localClient();
try {
  const email = `directory-${randomUUID()}@example.test`,
    password = randomUUID() + "Aa!";
  const user = await createConfirmedLocalUser(email, password, {
    ...qaSignupConsent,
    role: "brand",
    name: "가상 QA 광고주",
  });
  users.push(user.id);
  const owner = localClient();
  assert.equal(
    (await owner.auth.signInWithPassword({ email, password })).error,
    null,
  );
  sql(`insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published) values('${user.id}','${tag} 가상 광고사','테크','가상 QA 상품을 소개하는 격리 검증 브랜드',true) on conflict(owner_id) do update set brand_name=excluded.brand_name,industry=excluded.industry,introduction=excluded.introduction,published=excluded.published;
 insert into public.brand_contacts(owner_id,contact_name,contact_email)values('${user.id}','PRIVATE-CONTACT','private-${tag}@example.test');
 insert into public.brand_products(owner_id,name,description)values('${user.id}','PRIVATE-${tag}','비공개 상품은 공개 광고주 검색에서 조회되면 안 됩니다');
 insert into public.campaigns(owner_id,brief,status,is_demo,created_at)
 select '${user.id}',brief||jsonb_build_object('title','${tag} 캠페인 '||lpad(n::text,3,'0'),'product','${tag} 공개 상품','category','테크','budget_krw',(n%3+1)*100000),'published',false,now()-n*interval'1 second'
 from generate_series(1,205)n cross join lateral(select brief from public.campaigns limit 1)c;
 insert into public.campaigns(owner_id,brief,status,is_demo)select '${user.id}',brief||jsonb_build_object('title','${tag} 비공개 초안'),'draft',false from public.campaigns limit 1;`);
  const call = async (filters, cursor = null, limit = 7, db = anon) => {
    const r = await db.rpc("campaign_directory_page", {
      p_filters: filters,
      p_cursor: cursor,
      p_limit: limit,
    });
    assert.equal(r.error, null);
    return r.data;
  };
  let cursor = null;
  const ids = [];
  let last = -1;
  do {
    const p = await call({ query: tag, sort: "budget_low" }, cursor, 7);
    assert.equal(p.total, 205);
    for (const row of p.items) {
      assert.ok(row.brief.budget_krw >= last);
      last = row.brief.budget_krw;
      ids.push(row.id);
      assert.equal(Object.hasOwn(row, "owner_id"), false);
    }
    cursor = p.nextCursor;
  } while (cursor);
  assert.equal(ids.length, 205);
  assert.equal(
    new Set(ids).size,
    205,
    "no lost/duplicated ties across 30 pages",
  );
  const bounded = await call({
    query: tag,
    minBudget: 200000,
    maxBudget: 200000,
  });
  assert.equal(bounded.total, 69);
  assert.ok(bounded.items.every((x) => x.brief.budget_krw === 200000));
  const late = await call({ query: tag + " 캠페인 205" });
  assert.equal(late.total, 1, "match beyond old 180 window");
  const first = await call({ query: tag });
  assert.ok(first.nextCursor);
  assert.equal(
    (
      await anon.rpc("campaign_directory_page", {
        p_filters: { query: tag, sort: "deadline" },
        p_cursor: first.nextCursor,
      })
    ).error?.code,
    "22023",
  );
  assert.equal(
    (
      await anon.rpc("campaign_directory_page", {
        p_filters: { sort: "sql_injection" },
      })
    ).error?.code,
    "22023",
  );
  assert.equal(
    (
      await anon.rpc("campaign_directory_page", {
        p_filters: {},
        p_cursor: "%%%",
      })
    ).error?.code,
    "22023",
  );
  assert.equal((await call({ query: tag + " 비공개 초안" })).total, 0);
  assert.equal(
    (await call({ query: tag + " 비공개 초안" }, null, 7, owner)).total,
    1,
  );
  const brands = await anon.rpc("brand_directory_page", {
    p_filters: { query: tag + " 공개 상품" },
    p_limit: 1,
  });
  assert.equal(brands.error, null);
  assert.equal(brands.data.total, 1);
  assert.equal(brands.data.items[0].campaignCount, 205);
  assert.equal(JSON.stringify(brands.data).includes("PRIVATE-"), false);
  assert.equal(JSON.stringify(brands.data).includes(user.id), false);
  assert.equal(
    (
      await anon.rpc("brand_directory_page", {
        p_filters: { query: "PRIVATE-" + tag },
      })
    ).data.total,
    0,
  );
  assert.equal(
    (await call({ query: tag, brand: brands.data.items[0].id })).total,
    205,
  );
  console.log(
    "PASS 205-row search, 30 cursor pages, stable ties, budgets, late match, draft isolation, cursor binding, advertiser/product search and private-data exclusion",
  );
} finally {
  for (const id of users) {
    sql(
      `delete from public.campaigns where owner_id='${id}';delete from public.brand_products where owner_id='${id}';delete from public.brand_contacts where owner_id='${id}';delete from public.brand_profiles where owner_id='${id}';`,
    );
    assert.equal((await admin.auth.admin.deleteUser(id)).error, null);
  }
}
