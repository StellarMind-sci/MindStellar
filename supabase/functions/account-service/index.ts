import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { createHandler, failure } from './handler.mjs';
import { validateWebP } from './image.mjs';
import { createDeletionWorker, createMaintenanceWorker, storageUploadFailure, verifyMaintenance } from './worker.mjs';
import { decode } from './vendor/ts-webp.mjs';

const url=Deno.env.get('SUPABASE_URL')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,options);
const bucket=admin.storage.from('account-avatars');
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async(s:string)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
async function rpc(a:string,p:unknown={}){
 const {data,error}=await admin.rpc('account_service',{a,p});
 if(error){const code=['unauthorized','revision_conflict','deleting','challenge_expired','rate_limited','invalid_request'].find(c=>error.message===c);throw failure(code||'unavailable');}return data;
}
async function remove(paths:string[]){if(!paths.length)return;const {error}=await bucket.remove(paths);if(error)throw failure('unavailable');}
const runDeletion=createDeletionWorker({rpc,remove,
 list:async(uid:string)=>{const {data,error}=await bucket.list(uid,{limit:100});if(error)throw failure('unavailable');return data.map(x=>`${uid}/${x.name}`);},
 deleteUser:async(uid:string)=>{const {error}=await admin.auth.admin.deleteUser(uid,false);if(error&&error.code!=='user_not_found')throw failure('unavailable');},
});
const handler=createHandler({rpc,hash,randomId:()=>crypto.randomUUID(),runDeletion,
 authenticate:async(token:string)=>{
  const {data,error}=await admin.auth.getUser(token);if(error||!data.user)throw failure('unauthorized');
  let claims;try{claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));}catch{throw failure('unauthorized');}
  if(claims.sub!==data.user.id||typeof claims.session_id!=='string')throw failure('unauthorized');
  // JWT was independently verified by Auth; now enforce server-side session revocation.
  await rpc('session.check',{uid:data.user.id,sid:claims.session_id});
  return {...data.user,sessionId:claims.session_id};
 },
 validateImage:(bytes:Uint8Array)=>validateWebP(bytes,decode),
 upload:async(path:string,bytes:Uint8Array)=>{const {error}=await bucket.upload(path,bytes,{contentType:'image/webp',upsert:false,cacheControl:'0'});if(error)throw storageUploadFailure(error);},remove,
 sendOtp:async(email:string)=>{const client=createClient(url,anon,options);const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false}});if(error)throw failure(error.status===429?'rate_limited':'unavailable');},
 verifyOtp:async(email:string,token:string)=>{const client=createClient(url,anon,options);const {data,error}=await client.auth.verifyOtp({email,token,type:'email'});if(error||!data.user)throw failure('challenge_expired');return {id:data.user.id,accessToken:data.session?.access_token};},
 revokeVerified:async(v:any)=>{if(v?.accessToken)await admin.auth.admin.signOut(v.accessToken,'local');},
 isMaintenance:(token:string)=>verifyMaintenance(token,hash,rpc),
 maintenance:createMaintenanceWorker({rpc,remove,runDeletion}),
});
Deno.serve(handler);
