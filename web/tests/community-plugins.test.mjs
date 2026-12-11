import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityPlugins,createCommunityContext} from '../modules/community-plugins.mjs';
import {sha256Text} from '../modules/plugin-packages.mjs';
import {createAccountManager} from '../modules/account-manager.mjs';
import {ACCOUNT_INDEX,ACCOUNT_CURRENT,sessionKey} from '../modules/account-session-store.mjs';
import {createClient} from '@supabase/supabase-js';
const pkg=()=>({manifest:{schemaVersion:1,apiVersion:1,id:'study-helper',name:'学习助手',version:'1.0.0',description:'学习插件',tags:['学习'],kind:'sandbox',entry:'index.html'},files:{'index.html':'<h1>学习助手</h1>'}});
const metadata=async(value=pkg())=>({id:value.manifest.id,name:value.manifest.name,version:value.manifest.version,description:value.manifest.description,tags:value.manifest.tags,sha256:await sha256Text(JSON.stringify(value)),bytes:new TextEncoder().encode(JSON.stringify(value)).length,publishedAt:'2026-11-25T00:00:00Z',updatedAt:'2026-11-25T00:00:00Z',isOwner:true,published:true});
const pause=()=>{let resolve;return {promise:new Promise(done=>{resolve=done;}),resolve:(...args)=>resolve(...args)};};

test('publication requires explicit confirmation and strips no unapproved package fields',async()=>{
 const calls=[],entry=await metadata(),market=createCommunityPlugins({getContext:()=>({request:async(...args)=>{calls.push(args);return entry;}})});
 await assert.rejects(market.publish(pkg()),{code:'community_confirmation_required'});
 await assert.rejects(market.publish({...pkg(),ownerId:'forged'},{confirmPublic:true}));
 assert.equal(calls.length,0);
 assert.deepEqual(await market.publish(pkg(),{confirmPublic:true}),entry);
 assert.deepEqual(calls[0],['community_plugin_publish',{p_package_text:JSON.stringify(pkg()),p_sha256:entry.sha256,p_confirm_public:true,p_expected_sha256:null}]);
 await market.publish(pkg(),{confirmPublic:true,expectedSha256:entry.sha256});
 assert.equal(calls[1][1].p_expected_sha256,entry.sha256);
});

test('catalog exposes only public metadata and downloads verify both the pin and package identity',async()=>{
 const entry=await metadata();let data={items:[{...entry,ownerId:'must-not-leak',packageText:'secret'}],nextCursor:''};
 const market=createCommunityPlugins({getContext:()=>({request:async()=>data})});
 assert.deepEqual(await market.list(),{items:[entry],nextCursor:''});
 data={packageText:JSON.stringify(pkg()),sha256:entry.sha256};
 assert.deepEqual(await market.download(entry.id,{expectedSha256:entry.sha256}),pkg());
 data.packageText+=' ';
 await assert.rejects(market.download(entry.id,{expectedSha256:entry.sha256}),{code:'community_integrity_mismatch'});
 data.packageText=JSON.stringify(pkg());
 await assert.rejects(market.download('another-helper',{expectedSha256:entry.sha256}),{code:'id_mismatch'});
 const controller=new AbortController();controller.abort();
 await assert.rejects(market.download(entry.id,{expectedSha256:entry.sha256,signal:controller.signal}),{name:'AbortError'});
});

test('withdrawal requires a pinned version and server errors become actionable Chinese text',async()=>{
 const entry=await metadata();let data={...entry,published:false};let calls=0;
 const market=createCommunityPlugins({getContext:()=>({request:async()=>{calls++;if(data instanceof Error)throw data;return data;}})});
 await assert.rejects(market.withdraw(entry.id),{code:'community_invalid_request'});assert.equal(calls,0);
 assert.equal((await market.withdraw(entry.id,{expectedSha256:entry.sha256})).published,false);
 data=new Error('community_identity_taken');
 await assert.rejects(market.publish(pkg(),{confirmPublic:true}),/其他作者/);
 data=new Error('internal query and secret');
 await assert.rejects(market.list(),error=>/检查网络/.test(error.message)&&!error.message.includes('secret'));
 await assert.rejects(createCommunityPlugins().list(),{code:'community_unavailable'});
});

test('context refuses mismatched SDK sessions and rejects a late reply after account switch',async()=>{
 let current=true,calls=0;const gate=pause();
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'a'}}}})},rpc:async()=>{calls++;return gate.promise;}};
 const context=createCommunityContext({client,owner:'b'});
 await assert.rejects(context.request('community_plugin_catalog',{}),{code:'session_changed'});assert.equal(calls,0);
 const active=createCommunityContext({client,owner:'a',assertCurrent:()=>{if(!current)throw {code:'session_changed'};}});
 const pending=active.request('community_plugin_catalog',{});
 await new Promise(resolve=>setImmediate(resolve));current=false;gate.resolve({data:{items:[],nextCursor:''}});
 await assert.rejects(pending,{code:'session_changed'});
});

test('real SDK integration uses anonymous catalog, selected account RPC, and cancels hashing after a switch',async()=>{
 const memory=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};};
 const storage=memory(),tabStorage=memory(),calls=[],encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const user=id=>({id,email:id+'@test.dev',aud:'authenticated',created_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{}});
 const token=id=>encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:id,exp:Math.floor(Date.now()/1000)+3600,session_id:'session-'+id})+'.c2lnbmF0dXJl';
 const entry=await metadata();let gate=null;
 const request=async(input,init={})=>{
  const endpoint=new URL(String(input)),headers=new Headers(init.headers),auth=headers.get('Authorization')?.replace('Bearer ',''),owner=auth?.split('.').length===3?JSON.parse(Buffer.from(auth.split('.')[1],'base64url')).sub:null;
  const body=init.body?JSON.parse(init.body):{};let data;
  if(endpoint.pathname==='/auth/v1/user')data=user(owner);
  else if(endpoint.pathname==='/functions/v1/account-service')data={data:{id:owner,email:user(owner).email,display_name:owner,avatar_path:null,revision:1,lifecycle:'active'}};
  else if(endpoint.pathname.startsWith('/rest/v1/rpc/')){calls.push({owner,body,path:endpoint.pathname});if(gate)await gate.promise;data=endpoint.pathname.endsWith('catalog')?{items:[],nextCursor:''}:entry;}
  else throw Error('Unexpected endpoint '+endpoint.pathname);
  return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
 };
 const manager=createAccountManager({createClient:(url,key,options)=>createClient(url,key,{...options,global:{fetch:request}}),config:{url:'https://test.supabase.co',publishableKey:'sb_publishable_test'},storage,tabStorage,fetch:request});
 try{
  await manager.start();await manager.communityPlugins.list();assert.equal(calls[0].owner,null);
  await assert.rejects(manager.communityPlugins.list({mine:true}),{code:'community_login_required'});
  storage.setItem(ACCOUNT_INDEX,JSON.stringify(['a','b'].map(id=>({id,email:id+'@test.dev',name:id,needsLogin:false,epoch:0}))));
  for(const id of ['a','b'])storage.setItem(sessionKey(id),JSON.stringify({access_token:token(id),refresh_token:'refresh-'+id,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user:user(id)}));
  assert.equal(await manager.switchAccount('a'),true);
  await manager.communityPlugins.list({mine:true});assert.equal(calls.at(-1).owner,'a');assert.equal(calls.at(-1).body.p_mine,true);
  const before=calls.length,pending=manager.communityPlugins.publish(pkg(),{confirmPublic:true});
  const rejected=assert.rejects(pending,{code:'session_changed'});
  await manager.switchAccount('b');await rejected;assert.equal(calls.length,before,'no publication is sent under the replacement account');
  await manager.communityPlugins.publish(pkg(),{confirmPublic:true});assert.equal(calls.at(-1).owner,'b');
  gate=pause();const late=manager.communityPlugins.list({mine:true});const lateRejected=assert.rejects(late,{code:'session_changed'});
  for(let i=0;i<20&&!calls.at(-1).path.endsWith('catalog');i++)await new Promise(resolve=>setImmediate(resolve));
  await manager.switchAccount('a');gate.resolve();await lateRejected;
  assert.equal(tabStorage.getItem(ACCOUNT_CURRENT),'a');
 }finally{manager.dispose();}
});
