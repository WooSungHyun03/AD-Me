// R001: real local Auth/PostgREST column grants, owner policies and proof privacy.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { localClient, localRuntime, sql, createConfirmedLocalUser } from './support/local-qa.mjs';
import { enableLocalConsent, qaSignupConsent } from './support/consent-fixture.mjs';
localRuntime();
enableLocalConsent();
const users=[];
const admin=localClient(localRuntime().SERVICE_ROLE_KEY);
const accounts=[];
try {
  for(const role of ['brand','creator']){
    const email=`account-grants-${randomUUID()}@example.test`, password=randomUUID()+'Aa!';
    const user=await createConfirmedLocalUser(email,password,{...qaSignupConsent,role,name:'권한 검증'});
    users.push(user.id);
    const db=localClient();
    assert.equal((await db.auth.signInWithPassword({email,password})).error,null);
    accounts.push(db);
  }
  const [brand,creator]=accounts;
  const changed=await brand.from('profiles').update({name:'수정된 계정',analytics_opt_out:true}).eq('id',users[0]).select('name,analytics_opt_out');
  assert.equal(changed.error,null,'own name/analytics update must remain usable');
  assert.deepEqual(changed.data,[{name:'수정된 계정',analytics_opt_out:true}]);
  assert.ok((await brand.from('profiles').update({role:'admin'}).eq('id',users[0])).error,'role escalation denied');
  const foreign=await brand.from('profiles').update({name:'변조 시도'}).eq('id',users[1]).select('id');
  assert.deepEqual(foreign.data,[],'other account update affects zero rows');
  const creatorId=`user-${users[1]}`;
  sql(`insert into public.creators(id,owner_id,profile) select '${creatorId}','${users[1]}',profile||'{"is_demo":false}'::jsonb from public.creators where profile->>'is_demo'='true' limit 1 on conflict(id) do nothing; insert into public.creator_claims(creator_id,claimant_id,code_hash,expires_at) values('${creatorId}','${users[1]}','PRIVATE-PROOF-HASH',now()+interval '1 hour');`);
  const columns='id,creator_id,claimant_id,method,status,expires_at,created_at,reviewed_at';
  const mine=await creator.from('creator_claims').select(columns);
  assert.equal(mine.error,null,'owner-safe claim projection is readable');
  assert.equal(mine.data.length,1);
  assert.equal(mine.data[0].claimant_id,users[1]);
  assert.deepEqual((await brand.from('creator_claims').select(columns)).data,[]);
  assert.ok((await creator.from('creator_claims').select('code_hash')).error,'proof hash remains denied');
  assert.ok((await creator.from('creator_claims').select('reviewed_by')).error,'reviewer identity remains denied');
  assert.ok((await localClient().from('creator_claims').select(columns)).error,'anonymous claims remain denied');
  console.log('PASS account update, owner isolation, role denial, claim projection and private proof denial');
} finally {
  if(users[1])sql(`delete from public.creator_claims where claimant_id='${users[1]}'; delete from public.creators where owner_id='${users[1]}';`);
  for(const id of users)assert.equal((await admin.auth.admin.deleteUser(id)).error,null);
}
