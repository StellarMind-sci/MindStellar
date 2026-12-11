import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../../supabase/functions/account-service/handler.mjs';
import { validateWebP } from '../../supabase/functions/account-service/image.mjs';
import { createDeletionWorker, createMaintenanceWorker, storageUploadFailure, verifyMaintenance } from '../../supabase/functions/account-service/worker.mjs';
import { encode,decode } from '../../supabase/functions/account-service/vendor/ts-webp.mjs';

const post = (body, token = 'valid') => new Request('https://service.test', {method:'POST',headers: token ? {authorization:`Bearer ${token}`} : {},body:JSON.stringify(body)});
function fixture(overrides={}) {
 const calls=[];
 const deps={authenticate:async()=>({id:'a',email:'a@example.test',sessionId:'s'}),rpc:async(action,p)=>{calls.push([action,p]); if(action==='profile.get')return {id:'a',revision:1,lifecycle:'active'}; return {};},hash:async s=>'hash:'+s,randomId:()=> 'random',validateImage:async()=>new Uint8Array(10),upload:async()=>{},remove:async()=>{},sendOtp:async()=>{},verifyOtp:async()=>({id:'a'}),revokeVerified:async()=>{},runDeletion:async()=>({status:'pending'}),maintenance:async()=>({}),isMaintenance:async()=>false,...overrides};
 return {handler:createHandler(deps),calls};
}
test('authentication and strict payload whitelist',async()=>{
 const {handler}=fixture();
 assert.equal((await handler(post({action:'profile.get'},''))).status,401);
 assert.equal((await handler(post({action:'profile.get',ownerId:'b'}))).status,400);
});
test('profile is bound to verified identity and optimistic conflicts preserved',async()=>{
 const {handler,calls}=fixture(); await handler(post({action:'profile.get'})); assert.equal(calls[0][1].uid,'a');
 const f=fixture({rpc:async()=>{throw Object.assign(new Error(),{code:'revision_conflict'});}});
 assert.equal((await f.handler(post({action:'profile.save',display_name:'new',expected_revision:0}))).status,409);
});
test('OTP verification cannot delete a different auth user',async()=>{
 const {handler,calls}=fixture({verifyOtp:async()=>({id:'b'})});
 assert.equal((await handler(post({action:'delete.confirm',challenge_id:'c',otp:'123456',receipt:'a'.repeat(64)}))).status,401);
 assert.ok(!calls.some(([a])=>a==='delete.begin'));
});
test('expired or consumed challenge prevents auth call',async()=>{
 let verified=false;const {handler}=fixture({rpc:async a=>{if(a==='challenge.check')throw Object.assign(new Error(),{code:'challenge_expired'});return null;},verifyOtp:async()=>{verified=true;}});
 assert.equal((await handler(post({action:'delete.confirm',challenge_id:'c',otp:'123456',receipt:'a'.repeat(64)}))).status,400);assert.equal(verified,false);
});
test('receipt recovery requires no JWT and cannot target user ID',async()=>{
 const {handler}=fixture({rpc:async()=>({status:'completed'})});
 assert.deepEqual(await (await handler(post({action:'delete.status',receipt:'a'.repeat(64)},''))).json(),{data:{status:'completed'}});
 assert.equal((await handler(post({action:'delete.status',receipt:'a'.repeat(64),uid:'b'},''))).status,400);
});
test('upload uncertainty never marks operation finished',async()=>{
 const {handler,calls}=fixture({rpc:async(a,p)=>{calls.push([a,p]);return a==='avatar.begin'?{path:'a/random.webp'}:{};},upload:async()=>{throw Error('network');}});
 assert.equal((await handler(post({action:'avatar.save',image_base64:'AAAA',expected_revision:0}))).status,503);
 assert.ok(!calls.some(([a])=>a==='avatar.finish'));
});
test('only scheduler can run maintenance',async()=>{
 const {handler}=fixture(); assert.equal((await handler(post({action:'maintenance'}))).status,401);
});
test('invalid images are rejected before decoder',async()=>{
 for(const bytes of [new Uint8Array(),new TextEncoder().encode('<svg/>'),new Uint8Array(524289)])await assert.rejects(validateWebP(bytes,async()=>({width:512,height:512})));
});
test('real decoder accepts 512px lossy/lossless/alpha and rejects dimensions, animation and corruption',async()=>{
 const pixels=new Uint8Array(512*512*4).fill(255);
 for(const lossless of [true,false]){
  for(const alpha of [false,true]){
   pixels[3]=alpha?0:255;
   const bytes=encode({data:pixels,width:512,height:512},{lossless});
   assert.equal((await validateWebP(bytes,decode)).length,bytes.length);
  }
 }
 await assert.rejects(validateWebP(encode({data:new Uint8Array(4*16*16),width:16,height:16}),decode));
 const broken=new Uint8Array(30);broken.set(new TextEncoder().encode('RIFF'));const v=new DataView(broken.buffer);v.setUint32(4,22,true);broken.set(new TextEncoder().encode('WEBPVP8 '),8);v.setUint32(16,10,true);broken.set([0x9d,1,0x2a],23);broken[27]=2;broken[29]=2;
 await assert.rejects(validateWebP(broken,decode));
 const anim=encode({data:pixels,width:512,height:512},{lossless:false});
 assert.equal(new TextDecoder().decode(anim.subarray(12,16)),'VP8X');anim[20]|=2;
 await assert.rejects(validateWebP(anim,decode));
});
function workerFixture({pending=false,failRemove=false}={}){
 const calls=[];let objects=['a/one.webp'];let completed=false;let deleted=false;
 const worker=createDeletionWorker({
  rpc:async(a,p)=>{calls.push(a);if(a==='delete.claim')return completed?null:{uid:'a',lease_id:'lease'};if(a==='delete.inspect')return {pending_upload:pending};if(a==='delete.complete'){completed=true;return {status:'completed'};}return {};},
  list:async()=>objects,
  remove:async()=>{if(failRemove)throw Error();objects=[];},
  deleteUser:async()=>{deleted=true;calls.push('auth.delete');},
 });return {worker,calls,isDeleted:()=>deleted,resolve:()=>{pending=false;failRemove=false;},getJob:()=>({uid:'a',hash:'hash',status:completed?'completed':'pending'})};
}
test('in-flight upload prevents completed even after empty bucket; subsequent retry converges',async()=>{
 const f=workerFixture({pending:true});assert.deepEqual(await f.worker(f.getJob()),{status:'pending'});assert.equal(f.isDeleted(),false);
 f.resolve();assert.deepEqual(await f.worker(f.getJob()),{status:'completed'});assert.equal(f.isDeleted(),true);
 await f.worker(f.getJob());assert.equal(f.calls.filter(x=>x==='auth.delete').length,1);
});
test('storage cleanup failure keeps pending and retries before auth deletion',async()=>{
 const f=workerFixture({failRemove:true});assert.deepEqual(await f.worker(f.getJob()),{status:'pending'});assert.equal(f.isDeleted(),false);
 f.resolve();assert.deepEqual(await f.worker(f.getJob()),{status:'completed'});
});
test('request body bound and invalid OTP/receipt do not reach auth',async()=>{
 const {handler}=fixture();assert.equal((await handler(post({action:'profile.save',display_name:'x'.repeat(710000)}))).status,400);
 assert.equal((await handler(post({action:'delete.confirm',challenge_id:'c',otp:'123456',receipt:'short'}))).status,400);
});
test('definitive upload rejection closes its ledger; transport uncertainty does not',async()=>{
 for(const code of [400,401,403,413,415,422]){
  const calls=[];const {handler}=fixture({rpc:async(a)=>{calls.push(a);return a==='avatar.begin'?{path:'a/new.webp'}:{};},upload:async()=>{throw storageUploadFailure({statusCode:String(code)});}});
  assert.equal((await handler(post({action:'avatar.save',image_base64:'AAAA',expected_revision:0}))).status,503);
  assert.ok(calls.includes('avatar.abort'));
 }
 for(const code of [408,409,429,500,504,undefined])assert.equal(storageUploadFailure({statusCode:code}).uploadTerminated,false);
});
test('finalize transient failure retries without reupload',async()=>{
 let finishes=0,uploads=0;const {handler}=fixture({upload:async()=>uploads++,rpc:async(a)=>{if(a==='avatar.begin')return {path:'a/new.webp'};if(a==='avatar.finish'){if(++finishes===1)throw Error();return {id:'a',revision:1};}return {};}});
 assert.equal((await handler(post({action:'avatar.save',image_base64:'AAAA',expected_revision:0}))).status,200);assert.equal(uploads,1);assert.equal(finishes,2);
});
test('maintenance recovers durable uploads before cleanup or deletion',async()=>{
 const calls=[];const run=createMaintenanceWorker({rpc:async(a)=>{calls.push(a);if(a==='maintenance.list')return {recover:[{path:'a/x'}],cleanup:[{path:'a/y'}],jobs:[{uid:'a'}]};return {};},remove:async()=>calls.push('remove'),runDeletion:async()=>calls.push('delete')});
 await run();assert.ok(calls.indexOf('avatar.recover')<calls.indexOf('remove'));assert.ok(calls.indexOf('avatar.recover')<calls.indexOf('delete'));
});
test('scheduler auth hashes token; empty values cannot be authorized',async()=>{
 const calls=[];const rpc=async(a,p)=>{calls.push([a,p]);return p.hash==='hashed-secret';};
 assert.equal(await verifyMaintenance('',async()=>'',rpc),false);
 assert.equal(await verifyMaintenance('secret',async t=>'hashed-'+t,rpc),true);
 assert.equal(await verifyMaintenance('wrong',async t=>'hashed-'+t,rpc),false);
 assert.deepEqual(calls[0],['maintenance.verify',{hash:'hashed-secret'}]);
});
