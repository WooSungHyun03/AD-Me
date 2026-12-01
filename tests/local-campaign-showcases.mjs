// Reversible isolated database fixtures; no provider/hosted writes.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {localRuntime,localClient,sql,createConfirmedLocalUser} from './support/local-qa.mjs';
import {qaSignupConsent,enableLocalConsent} from './support/consent-fixture.mjs';
localRuntime();enableLocalConsent();
const admin=localClient(localRuntime().SERVICE_ROLE_KEY),anon=localClient(),users=[],tag='showcase-'+randomUUID();
try{
 assert.equal(sql('select count(*) from adme_ops.campaign_showcases'),'0','isolated run starts without editorial fixtures');
 for(let n=0;n<8;n++){
  const user=await createConfirmedLocalUser(`${tag}-${n}@example.test`,randomUUID()+'Aa!',{...qaSignupConsent,role:'brand',name:'가상 QA 광고주'});users.push(user.id);
  assert.equal((await admin.auth.admin.updateUserById(user.id,{app_metadata:{adme_public_example:true}})).error,null);
  sql(`insert into public.brand_profiles(owner_id,brand_name,industry,introduction,published)values('${user.id}','가상 예시 광고주 ${n}','시연','가상 QA 공개 브랜드입니다',true) on conflict(owner_id) do update set brand_name=excluded.brand_name,industry=excluded.industry,introduction=excluded.introduction,published=excluded.published;
   insert into public.campaigns(owner_id,seed_id,brief,status,is_demo)select '${user.id}','public-example-${tag}-${n}-'||i,brief||jsonb_build_object('title','가상 예시 반복 캠페인 ${n}'),'closed',true from generate_series(1,2)i cross join lateral(select brief from public.campaigns limit 1)c;`);
 }
 const originals=sql(`select md5(string_agg(id::text||brief::text||status,','order by id))from public.campaigns where owner_id in('${users.join("','")}')`);
 assert.equal(sql('select adme_ops.seed_campaign_showcases()'),'8');
 const result=await anon.rpc('campaign_directory_page',{p_filters:{},p_limit:50});assert.equal(result.error,null);
 const examples=result.data.items.filter(x=>x.is_example);assert.equal(examples.length,8);assert.equal(new Set(examples.map(x=>x.brief.title)).size,8);assert.equal(new Set(examples.map(x=>x.image_key)).size,8);assert.equal(new Set(examples.map(x=>x.brand_id)).size,8);
 for(const row of examples){assert.equal(row.is_demo,true);assert.equal(row.accepting,true);assert.equal(row.status,'published');assert.ok(Date.parse(row.recruit_until)>Date.now());for(const k of ['requirements','guide','deliverables','timeline'])assert.ok(row.story[k].length>=3);assert.ok(row.story.application.includes('지원 내역'));assert.ok(!JSON.stringify([row.story,row.brand_name]).match(/· 시연|시연 설명|가상|예시/));assert.equal(Object.hasOwn(row,'owner_id'),false);}
 const brands=await anon.rpc('brand_directory_page',{p_filters:{},p_limit:50});assert.equal(brands.error,null);assert.equal(brands.data.items.filter(x=>x.isExample).length,8);for(const row of examples)assert.ok(brands.data.items.some(b=>b.id===row.brand_id&&b.brandName===row.brand_name&&b.products.includes(row.brief.product)));
 const historical=sql(`select id from public.campaigns where owner_id='${users[0]}' and id not in(select campaign_id from adme_ops.campaign_showcases)limit 1`);
 const one=await anon.rpc('marketplace_board',{p_id:historical});assert.equal(one.error,null);assert.equal(one.data[0].id,historical,'retained legacy detail ID');
 const hiddenEmail=`${tag}-without-public-brand@example.test`,hiddenPassword=randomUUID()+'Aa!';
 const hiddenOwner=await createConfirmedLocalUser(hiddenEmail,hiddenPassword,{...qaSignupConsent,role:'brand',name:'가상 QA 비공개 광고주'});users.push(hiddenOwner.id);
 const hiddenCampaign=randomUUID();
 // A row published before the advertiser gate existed: still private to the public directory.
 sql(`alter table public.campaigns disable trigger campaign_advertiser_required;insert into public.campaigns(id,owner_id,brief,status,moderation_status,is_demo) select '${hiddenCampaign}','${hiddenOwner.id}',brief,'published','allowed',false from public.campaigns limit 1;alter table public.campaigns enable trigger campaign_advertiser_required;`);
 const hiddenPublic=await anon.rpc('marketplace_board',{p_id:hiddenCampaign});assert.equal(hiddenPublic.error,null);assert.deepEqual(hiddenPublic.data,[],'campaign without a published advertiser profile stays private');
 const ownerClient=localClient();assert.equal((await ownerClient.auth.signInWithPassword({email:hiddenEmail,password:hiddenPassword})).error,null);
 const hiddenPrivate=await ownerClient.rpc('marketplace_board',{p_id:hiddenCampaign});assert.equal(hiddenPrivate.error,null);assert.equal(hiddenPrivate.data[0].id,hiddenCampaign,'owner retains access to own campaign');
 assert.equal(sql(`select md5(string_agg(id::text||brief::text||status,','order by id))from public.campaigns where owner_id in('${users.slice(0,8).join("','")}')`),originals,'all original records are immutable');
 assert.ok((await anon.schema('adme_ops').from('campaign_showcases').select('*')).error,'private editorial storage is not an API table');
 assert.ok((await anon.rpc('seed_campaign_showcases')).error,'no client seeding function');
 console.log('PASS 16 originals retained; 8 distinct curated campaigns/advertisers/images; complete brief; open-until-deadline/demo gates; historical detail; unverified advertiser hidden publicly; owner access retained; no private seed/table access');
}finally{
 for(const id of users){sql(`delete from public.campaigns where owner_id='${id}';delete from public.brand_profiles where owner_id='${id}';`);assert.equal((await admin.auth.admin.deleteUser(id)).error,null);}
}
