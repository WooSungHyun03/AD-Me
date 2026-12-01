import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {localRuntime,localClient,sql,createConfirmedLocalUser} from './support/local-qa.mjs';
import {qaSignupConsent,enableLocalConsent} from './support/consent-fixture.mjs';
localRuntime();enableLocalConsent();
const admin=localClient(localRuntime().SERVICE_ROLE_KEY),db=localClient();let id;
try{
 const email=`supported-${randomUUID()}@example.test`,password=randomUUID()+'Aa1!';
 id=(await createConfirmedLocalUser(email,password,{...qaSignupConsent,role:'brand',name:'가상 상품 검증'})).id;
 assert.equal((await db.auth.signInWithPassword({email,password})).error,null);
 for(const sku of ['brand_pro','agency','ai_credits','search_run','job_application','chat_pass'])assert.equal((await db.rpc('create_test_order',{p_sku:sku})).error?.code,'PT422');
 for(const sku of ['brand_ai','bulk_message','job_post']){
  const [first,retry]=await Promise.all([db.rpc('create_test_order',{p_sku:sku}),db.rpc('create_test_order',{p_sku:sku})]);
  assert.equal(first.error,null);assert.equal(retry.error,null);assert.equal(first.data.id,retry.data.id);assert.equal(first.data.status,'pending');
 }
 assert.equal(sql(`select count(*)from public.orders where owner_id='${id}'`),'3');
 assert.equal(sql(`select count(*)from public.entitlements where owner_id='${id}'`),'0','pending orders grant no fabricated access');
 assert.equal((await db.rpc('create_test_order',{p_sku:'creator_hot'})).error?.code,'42501','opposite role still denied');
 console.log('PASS retired-plan purchases denied in DB; supported purchases and parallel retries return one pending order; no fake entitlement; role gate retained');
}finally{if(id){sql(`delete from public.orders where owner_id='${id}';`);assert.equal((await admin.auth.admin.deleteUser(id)).error,null);}}
