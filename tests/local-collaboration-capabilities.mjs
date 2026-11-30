import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {localRuntime,localClient,sql,createConfirmedLocalUser,ensureCreatorProfile,dropCreatorProfile} from './support/local-qa.mjs';
import {qaSignupConsent,enableLocalConsent} from './support/consent-fixture.mjs';
localRuntime();enableLocalConsent();
const admin=localClient(localRuntime().SERVICE_ROLE_KEY),anon=localClient(),users=[];let own,channel,channelReview;
async function account(role){const email=`capability-${randomUUID()}@example.test`,password=randomUUID()+'Aa1!';const user=await createConfirmedLocalUser(email,password,{...qaSignupConsent,role,name:'가상 역량 검증'});users.push(user.id);const db=localClient();assert.equal((await db.auth.signInWithPassword({email,password})).error,null);return{db,id:user.id};}
try{
 const brand=await account('brand'),creator=await account('creator');own=ensureCreatorProfile(creator.id);
 sql(`update public.creators set profile=profile||'{"is_available":true}'::jsonb where id='${own.id}';`);
 const ref=sql(`select adme_creator.public_reference('${own.id}')`);
 const read=async(db=anon)=>{const r=await db.rpc('creator_collaboration_capabilities',{p_refs:[ref]});assert.equal(r.error,null);return r.data[0];};
 assert.equal((await read()).verified,false,'profile claim label alone is not ownership proof');
 channel=sql("select channel_id from adme_ops.channels where title like 'QA YouTube%' and adme_ops.channel_fresh(channel_id) and not exists(select 1 from adme_ops.channel_claims c where c.channel_id=adme_ops.channels.channel_id and c.verified_at is not null)order by channel_id limit 1");assert.ok(channel);
 channelReview=sql(`select review from adme_ops.channels where channel_id='${channel}'`);sql(`update adme_ops.channels set review='accepted'where channel_id='${channel}'`); // explicit synthetic QA acceptance, restored below
 sql(`insert into adme_ops.channel_claims(owner_id,channel_id,consent_at,verified_at)values('${creator.id}','${channel}',now(),now());`);
 assert.deepEqual(await read(),{id:ref,verified:true,contactAvailable:false});
 assert.deepEqual(await read(brand.db),{id:ref,verified:true,contactAvailable:true});
 assert.equal((await read(creator.db)).contactAvailable,false,'self/opposite role denied');
 sql(`update public.creators set profile=jsonb_set(profile,'{is_available}','false')where id='${own.id}';`);assert.equal((await read(brand.db)).contactAvailable,false);
 sql(`update adme_ops.channel_claims set consent_at=null where owner_id='${creator.id}';`);assert.equal((await read()).verified,false);
 sql(`update public.creators set published=false where id='${own.id}';`);assert.equal((await brand.db.rpc('creator_collaboration_capabilities',{p_refs:[ref]})).data.length,0);
 assert.equal((await anon.rpc('creator_collaboration_capabilities',{p_refs:Array(201).fill(ref)})).error?.code,'22023');
 console.log('PASS capability flags require actual consented fresh ownership; anonymous/self/availability/publication gates; profile status cannot forge proof; bounded DTO');
}finally{if(own)dropCreatorProfile(own);for(const id of users){sql(`delete from adme_ops.channel_claims where owner_id='${id}';`);assert.equal((await admin.auth.admin.deleteUser(id)).error,null);}if(channel&&channelReview)sql(`update adme_ops.channels set review='${channelReview}'where channel_id='${channel}'`);}
