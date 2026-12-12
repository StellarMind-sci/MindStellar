import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createAccountOAuth} from '../modules/account-oauth.mjs';
const memory=()=>{const entries=new Map();return {entries,getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,String(v)),removeItem:k=>entries.delete(k)};};
function fixture(shared={}){
 const storage=shared.storage||memory(),calls=[],clients=[];let time=1000;
 const navigation={location:{href:'https://mindstellar.pages.dev/'},history:{replaceState(_a,_b,href){navigation.location.href=String(href);}}};
 const config={url:'https://example.supabase.co',publishableKey:'sb_publishable_test'};
 const oauth=createAccountOAuth({config,tabStorage:storage,navigation,now:()=>time,randomBytes:()=>crypto.getRandomValues(new Uint8Array(32)),createClient:(url,key,options)=>{
  const client=createClient(url,key,{...options,global:{fetch:async(input,init)=>{calls.push({url:String(input),body:JSON.parse(init.body)});return new Response(JSON.stringify({access_token:'fake-token',refresh_token:'fake-refresh',expires_in:3600,token_type:'bearer',provider_token:'never-persist',user:{id:'github-user',email:'github@example.com'}}),{headers:{'Content-Type':'application/json'}});}}});
  if(shared.beforeAuthorize){const original=client.auth.signInWithOAuth.bind(client.auth);client.auth.signInWithOAuth=async args=>{await shared.beforeAuthorize();return original(args);};}
  clients.push(client);return client;
 }});
 const callback=(authorization,extra={})=>{const back=new URL(new URL(authorization).searchParams.get('redirect_to'));for(const [k,v] of Object.entries({code:'one-use-code',...extra}))back.searchParams.set(k,v);navigation.location.href=back.href;};
 return {oauth,storage,calls,clients,navigation,callback,expire(){time+=600001;}};
}
test('GitHub uses S256 PKCE, survives reload, removes callback and never persists provider tokens',async()=>{
 const a=fixture(),authorization=await a.oauth.begin(),url=new URL(authorization);
 assert.equal(url.origin,'https://example.supabase.co');assert.equal(url.searchParams.get('provider'),'github');assert.equal(url.searchParams.get('code_challenge_method'),'s256');assert.ok(url.searchParams.get('code_challenge'));assert.equal(url.searchParams.get('scopes'),null);
 const b=fixture({storage:a.storage});b.callback(authorization);const finish=b.oauth.takeCallback();assert.equal(new URL(b.navigation.location.href).search,'');const client=await finish();assert.equal((await client.auth.getSession()).data.session.user.id,'github-user');assert.equal(b.calls.length,1);assert.ok(b.calls[0].body.code_verifier);assert.equal(b.storage.entries.size,0);assert.equal(b.oauth.takeCallback(),null);for(const c of [...a.clients,...b.clients])c.auth.stopAutoRefresh();
});
test('denial, expired, mismatched and replayed callbacks never exchange a code',async()=>{
 for(const kind of ['denied','expired','mismatch','replayed']){const f=fixture(),authorization=await f.oauth.begin();f.callback(authorization,kind==='denied'?{error:'access_denied',error_description:'untrusted text'}:kind==='mismatch'?{ms_state:'wrong'}:{});if(kind==='expired')f.expire();if(kind==='replayed')f.oauth.cancel();const finish=f.oauth.takeCallback();await assert.rejects(finish,err=>/^oauth_/.test(err.code));assert.equal(f.calls.length,0);assert.equal(f.storage.entries.size,0);assert.equal(new URL(f.navigation.location.href).search,'');for(const c of f.clients)c.auth.stopAutoRefresh();}
});
test('a bare code from an unrelated URL is not treated as a login callback',()=>{const f=fixture();f.navigation.location.href+='?code=unrelated';assert.equal(f.oauth.takeCallback(),null);assert.match(f.navigation.location.href,/unrelated/);});
test('cancel during authorization generation prevents late verifier writes and navigation',async()=>{
 let release;const gate=new Promise(r=>release=r),f=fixture({beforeAuthorize:()=>gate}),pending=f.oauth.begin();f.oauth.cancel();release();await assert.rejects(pending,error=>error.code==='oauth_cancelled');assert.equal(f.storage.entries.size,0);for(const c of f.clients)c.auth.stopAutoRefresh();
});
test('provider denial in a URL fragment is sanitized and shown as cancellation',async()=>{
 const f=fixture(),authorization=await f.oauth.begin();f.callback(authorization);f.navigation.location.href+='#error=access_denied&error_description=untrusted';const finish=f.oauth.takeCallback();assert.equal(new URL(f.navigation.location.href).hash,'');await assert.rejects(finish,error=>error.code==='oauth_cancelled');assert.equal(f.calls.length,0);for(const c of f.clients)c.auth.stopAutoRefresh();
});
