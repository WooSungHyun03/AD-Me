import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import sharp from 'sharp';
import {createConfirmedLocalUser,localRuntime,localClient,sql} from './support/local-qa.mjs';
import {enableLocalConsent,qaSignupConsent} from './support/consent-fixture.mjs';
import {enableLocalDeletionIntake} from './support/deletion-fixture.mjs';
localRuntime();enableLocalConsent();enableLocalDeletionIntake();
const admin=localClient(localRuntime().SERVICE_ROLE_KEY),users=[],files=[];
try{
 const dbs=[];
 for(const role of ['brand','creator']){
  const email=`avatar-${randomUUID()}@example.test`,password=randomUUID()+'Aa!';
  const u=await createConfirmedLocalUser(email,password,{...qaSignupConsent,role,name:'프로필 이미지 QA'});users.push(u.id);
  const db=localClient();assert.equal((await db.auth.signInWithPassword({email,password})).error,null);dbs.push(db);
 }
 const bytes=await sharp({create:{width:40,height:40,channels:3,background:'#7846db'}}).png().toBuffer();
 const hash=createHash('sha256').update(bytes).digest('hex');
 for(const [index,db]of dbs.entries()){
  const id=randomUUID(),path=users[index]+'/'+id+'.png';files.push(path);
  const reserve=await db.rpc('image_upload_reserve',{p_id:id,p_purpose:'profile_avatar',p_proposal:null,p_name:'profile.png',p_sha256:hash,p_bytes:bytes.length});assert.equal(reserve.error,null);
  assert.equal((await db.storage.from('adme-private-images').upload(path,bytes,{contentType:'image/png'})).error,null);
  assert.ok((await db.rpc('set_account_avatar',{p_file:id})).error,'unverified upload cannot become avatar');
  assert.equal((await admin.rpc('image_upload_verify',{p_id:id,p_owner:users[index],p_hash:hash,p_bytes:bytes.length})).error,null);
  assert.equal((await db.rpc('set_account_avatar',{p_file:id})).error,null);
  assert.equal((await db.rpc('my_account_avatar')).data,id);
  const other=dbs[1-index];assert.ok((await other.rpc('set_account_avatar',{p_file:id})).error);
  assert.ok((await other.rpc('image_file_access',{p_id:id})).error);
  assert.ok((await other.storage.from('adme-private-images').download(path)).error);
  assert.equal((await db.storage.from('adme-private-images').download(path)).error,null);
 }
 assert.ok((await localClient().rpc('my_account_avatar')).error);
 assert.equal((await dbs[0].rpc('set_account_avatar',{p_file:null})).error,null);
 assert.equal((await dbs[0].rpc('my_account_avatar')).data,null);
 const request=randomUUID(),receipt=randomBytes(32).toString('hex');
 const deleted=await admin.rpc('deletion_accept',{p_actor:users[1],p_id:request,p_receipt:receipt,p_reauth:new Date().toISOString()});assert.equal(deleted.error,null);
 const claimed=await admin.rpc('deletion_claim',{p_id:request,p_receipt:receipt});assert.equal(claimed.error,null);
 assert.equal(claimed.data.files.some(f=>f.source===files[1]),true,'avatar automatically enters existing quarantine plan');
 assert.ok((await dbs[1].rpc('image_file_access',{p_id:files[1].split('/')[1].slice(0,-4)})).error,'deletion revokes image access immediately');
 console.log('PASS both-role verified avatar, owner-only storage/read/link, anonymous denial, unlink and deletion quarantine enrollment');
}finally{
 await admin.storage.from('adme-private-images').remove(files);
 for(const id of users){sql(`delete from adme_privacy.quarantine_files where request_id in(select id from adme_privacy.requests where actor_id='${id}'); delete from adme_privacy.requests where actor_id='${id}'; delete from adme_upload.account_avatars where owner_id='${id}'; delete from adme_upload.files where owner_id='${id}';`);assert.equal((await admin.auth.admin.deleteUser(id)).error,null);}
}
