import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createProviderClient} from '../modules/ai-provider-client.mjs';
async function harness(t){
 const {createCodexAccounts,createCodexProvider}=await import('../server/codex-accounts.mjs');
 const root=await mkdtemp(path.join(os.tmpdir(),'mindstellar-codex-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const clients=[],opened=[];let saved=null;
 const auth=createCodexAccounts({root,vault:{load:async()=>saved,save:async value=>{saved=structuredClone(value);}},openBrowser:async url=>opened.push(url),createClient:async options=>{
  const rpc=new EventEmitter();rpc.calls=[];rpc.account=null;rpc.closed=false;rpc.options=options;
  rpc.request=async(method,params)=>{rpc.calls.push({method,params});
   if(method==='account/login/start')return {type:'chatgpt',loginId:'fixture-login',authUrl:'https://auth.openai.com/authorize?fixture=1'};
   if(method==='account/read')return {account:rpc.account};
   if(method==='account/logout'){rpc.account=null;return {};}
   if(method==='model/list')return {data:[{id:'fixture-model',model:'fixture-model',displayName:'Fixture',isDefault:true}],nextCursor:null};
   if(method==='account/rateLimits/read')return {rateLimits:{primary:{usedPercent:25,windowDurationMins:300,resetsAt:1900000000}}};
   if(method==='thread/start')return {thread:{id:'fixture-thread'}};
   if(method==='turn/start'){queueMicrotask(()=>{rpc.emit('notification','item/completed',{threadId:'fixture-thread',item:{type:'agentMessage',text:'OK'}});rpc.emit('notification','turn/completed',{threadId:'fixture-thread',turn:{id:'fixture-turn',status:'completed'}});});return {turn:{id:'fixture-turn'}};}
   return {};
  };
  rpc.respond=()=>{};rpc.close=async()=>{rpc.closed=true;};clients.push(rpc);return rpc;
 }});
 t.after(()=>auth.close());
 return {auth,clients,opened,provider:createCodexProvider({auth,fallback:createProviderClient({fetch:async()=>{throw new Error('subscription must not call HTTP API');}})})};
}
test('web subscription delegates browser authentication to Codex',async t=>{
 const h=await harness(t),pending=await h.auth.begin();
 assert.equal(pending.status,'pending');assert.equal(h.opened.length,1);
 assert.deepEqual(h.clients[0].calls.find(x=>x.method==='account/login/start').params,{type:'chatgpt'});
 assert.equal((await h.auth.status()).status,'pending');
 h.clients[0].account={type:'chatgpt',email:'learner@example.test',planType:'plus'};
 h.clients[0].emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const state=await h.auth.status();assert.equal(state.status,'connected');assert.equal(state.accounts[0].signedIn,true);
 assert.deepEqual(await h.auth.credential(state.activeAccountId),{});
 assert.ok(!JSON.stringify(state).includes('accessToken'));
});
test('subscription discovery, inference and usage use App Server',async t=>{
 const h=await harness(t);await h.auth.begin();h.clients[0].account={type:'chatgpt',email:'x@example.test'};
 h.clients[0].emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const state=await h.auth.status(),config={authMode:'chatgpt',accountId:state.activeAccountId,model:'fixture-model'};
 assert.equal((await h.provider.listModels(config,{})).models[0].id,'fixture-model');
 assert.equal((await h.provider.testConnection(config,{})).ok,true);
 const thread=h.clients[0].calls.find(x=>x.method==='thread/start');
 assert.equal(thread.params.ephemeral,true);assert.equal(thread.params.sandbox,'read-only');assert.equal(thread.params.model,'fixture-model');
 const usage=await h.provider.usage(config,{});assert.equal(usage.entries[0].value,25);assert.equal(usage.entries[0].unit,'%');
});
test('cancel targets pending login and logout clears selected account',async t=>{
 const h=await harness(t);await h.auth.begin();await h.auth.cancel();
 assert.deepEqual(h.clients[0].calls.find(x=>x.method==='account/login/cancel').params,{loginId:'fixture-login'});
 assert.notEqual((await h.auth.status()).status,'pending');
 await h.auth.begin();const rpc=h.clients.at(-1);rpc.account={type:'chatgpt',email:'x@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const state=await h.auth.status();await h.auth.signOut({accountId:state.activeAccountId});
 assert.ok(rpc.calls.some(x=>x.method==='account/logout'));assert.equal((await h.auth.status()).accounts.length,0);
 await assert.rejects(h.auth.credential(state.activeAccountId),e=>e.code==='chatgpt_login_required');
});
for(const [http,body,code] of [[400,{error:{message:'secret-echo'}},'provider_request_invalid'],[402,{error:{message:'secret-echo'}},'provider_quota_exhausted'],[429,{error:{code:'insufficient_quota',message:'secret-echo'}},'provider_quota_exhausted']]){
 test('provider error '+http+' is classified without raw message',async()=>{
  const client=createProviderClient({fetch:async()=>Response.json(body,{status:http})});
  await assert.rejects(client.testConnection({providerId:'deepseek',protocol:'openai',baseUrl:'https://api.deepseek.com',model:'test',maxTokens:64},{apiKey:'secret-echo'}),e=>e.code===code&&!e.message.includes('secret-echo'));
 });
}


test('login completion is recovered from account/read when notification is missed',async t=>{
 const h=await harness(t);await h.auth.begin();
 h.clients[0].account={type:'chatgpt',email:'recovered@example.test'};
 assert.equal((await h.auth.status()).status,'connected');
});
test('two ChatGPT accounts use separate Codex profiles and selected calls stay isolated',async t=>{
 const h=await harness(t);await h.auth.begin();h.clients[0].account={type:'chatgpt',email:'one@example.test'};
 h.clients[0].emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const first=(await h.auth.status()).activeAccountId;
 await h.auth.begin();h.clients[1].account={type:'chatgpt',email:'two@example.test'};
 h.clients[1].emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const second=(await h.auth.status()).activeAccountId;
 assert.notEqual(first,second);assert.notEqual(h.clients[0].options.home,h.clients[1].options.home);
 await h.provider.listModels({authMode:'chatgpt',accountId:first},{});
 assert.ok(h.clients[0].calls.some(x=>x.method==='model/list'));
 assert.ok(!h.clients[1].calls.some(x=>x.method==='model/list'));
 await h.auth.signOut({accountId:first});assert.equal((await h.auth.status()).activeAccountId,second);
});
test('subscription tasks return only allowed host tool proposals and keep token provenance',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'x@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const accountId=(await h.auth.status()).activeAccountId,original=rpc.request,responses=[];
 rpc.respond=(id,result)=>responses.push({id,result});
 rpc.request=async(method,params)=>{
  if(method!=='turn/start')return original(method,params);
  queueMicrotask(()=>{
   rpc.emit('request',{id:90,method:'item/tool/call',params:{threadId:'fixture-thread',tool:'task_create',callId:'call-1',arguments:{title:'Study'}}});
   rpc.emit('request',{id:91,method:'item/tool/call',params:{threadId:'fixture-thread',tool:'shell',callId:'call-2',arguments:{}}});
   rpc.emit('notification','thread/tokenUsage/updated',{threadId:'fixture-thread',tokenUsage:{total:{inputTokens:100,outputTokens:25,totalTokens:125}}});
   rpc.emit('notification','turn/completed',{threadId:'fixture-thread',turn:{id:'fixture-turn',status:'completed'}});
  });
  return {turn:{id:'fixture-turn'}};
 };
 const result=await h.provider.chat({authMode:'chatgpt',accountId,model:'fixture'},{},{tools:[{function:{name:'task_create',parameters:{type:'object'}}}],messages:[{role:'user',content:'Study'}]});
 assert.equal(result.toolCalls.length,1);assert.equal(result.toolCalls[0].name,'task_create');
 assert.equal(responses[0].result.success,true);assert.equal(responses[1].result.success,false);
 assert.match(responses[0].result.contentItems[0].text,/"executed":false/);
 assert.equal(result.usage.totalTokens,125);assert.match(result.usage.source,/App Server/);
});
test('failed App Server turns never become successful test connections',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'x@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const accountId=(await h.auth.status()).activeAccountId,original=rpc.request;
 rpc.request=async(method,params)=>{
  if(method!=='turn/start')return original(method,params);
  queueMicrotask(()=>rpc.emit('notification','turn/completed',{threadId:'fixture-thread',turn:{id:'fixture-turn',status:'failed',error:{message:'private-provider-input',codexErrorInfo:'usageLimitExceeded'}}}));
  return {turn:{id:'fixture-turn'}};
 };
 await assert.rejects(h.provider.testConnection({authMode:'chatgpt',accountId,model:'fixture'},{}),e=>e.code==='provider_quota_exhausted'&&!e.message.includes('private-provider-input'));
});
test('cancelling an active Codex task interrupts its exact turn',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'x@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const accountId=(await h.auth.status()).activeAccountId,original=rpc.request,controller=new AbortController();
 rpc.request=async(method,params)=>{
  if(method!=='turn/start')return original(method,params);
  setTimeout(()=>controller.abort(),10);return {turn:{id:'cancel-this-turn'}};
 };
 await assert.rejects(h.provider.testConnection({authMode:'chatgpt',accountId,model:'fixture'},{},controller.signal),e=>e.name==='AbortError');
 assert.ok(rpc.calls.some(x=>x.method==='turn/interrupt'&&x.params.turnId==='cancel-this-turn'));
});
test('Codex process environment never inherits developer credentials or configuration',async()=>{
 const {codexEnvironment}=await import('../server/codex-rpc.mjs');
 const env=codexEnvironment('fixture-home',{PATH:'system-path',OPENAI_API_KEY:'private',CODEX_HOME:'developer-home',CODEX_THREAD_ID:'developer-session',ANTHROPIC_API_KEY:'private',HTTPS_PROXY:'http://127.0.0.1:7890'});
 assert.equal(env.CODEX_HOME,'fixture-home');assert.equal(env.OPENAI_API_KEY,undefined);assert.equal(env.CODEX_THREAD_ID,undefined);
 assert.equal(env.HTTPS_PROXY,'http://127.0.0.1:7890');
});


test('reauthentication retains selected account ID and existing model connection reference',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'x@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const id=(await h.auth.status()).activeAccountId;
 await h.auth.begin({accountId:id});
 assert.equal(h.clients.length,1);
 assert.ok(rpc.calls.some(x=>x.method==='account/logout'));
 rpc.account={type:'chatgpt',email:'x@example.test'};
 assert.equal((await h.auth.status()).activeAccountId,id);
});
test('cancelling reauthentication leaves an addressable account for retry',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'x@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const id=(await h.auth.status()).activeAccountId;
 await h.auth.begin({accountId:id});await h.auth.cancel();
 const state=await h.auth.status();
 assert.ok(state.accounts.some(a=>a.id===id&&!a.signedIn));
});

test('cancellation interrupts a notified turn before its start response arrives',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'x@example.test'};
 const accountId=(await h.auth.status()).activeAccountId,original=rpc.request,controller=new AbortController();
 let release,notifyStarted;const ready=new Promise(resolve=>notifyStarted=resolve);
 rpc.request=async(method,params)=>{
  if(method!=='turn/start')return original(method,params);
  rpc.emit('notification','turn/started',{threadId:'fixture-thread',turn:{id:'early-turn'}});
  notifyStarted();return new Promise(resolve=>release=()=>resolve({turn:{id:'early-turn'}}));
 };
 const running=h.provider.testConnection({authMode:'chatgpt',accountId,model:'fixture'},{},controller.signal);
 const rejected=assert.rejects(running,e=>e.name==='AbortError');
 await ready;controller.abort();
 const interrupted=rpc.calls.some(x=>x.method==='turn/interrupt'&&x.params.turnId==='early-turn');
 release();await rejected;
 assert.equal(interrupted,true);
});

test('subscription chat forwards compressed image parts as App Server image inputs',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'images@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const accountId=(await h.auth.status()).activeAccountId;
 const images=Array.from({length:10},(_,index)=>'data:image/jpeg;base64,'+Buffer.from('image-'+index).toString('base64'));
 const messages=[{role:'system',content:'Describe only the supplied pictures.'},{role:'user',content:[{type:'text',text:'Compare these pictures'},...images.map(url=>({type:'image_url',image_url:{url}}))]}];
 const result=await h.provider.chat({authMode:'chatgpt',accountId,model:'fixture'},{},{messages});
 assert.equal(result.text,'OK');
 const turn=rpc.calls.find(call=>call.method==='turn/start');
 assert.equal(turn.params.input.length,11);
 assert.deepEqual(turn.params.input.slice(1),images.map(url=>({type:'image',url})));
 const conversation=JSON.parse(turn.params.input[0].text);
 assert.equal(conversation.length,1);assert.equal(conversation[0].role,'user');
 assert.match(conversation[0].content,/Compare these pictures/);assert.match(conversation[0].content,/用户附图 10/);
 assert.doesNotMatch(turn.params.input[0].text,/data:image/);
});

test('subscription chat rejects remote image URLs and oversized inline images before turn start',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt',email:'images@example.test'};
 rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
 const accountId=(await h.auth.status()).activeAccountId;
 for(const url of ['https://example.test/private.png','data:image/svg+xml;base64,PHN2Zz4=','data:image/jpeg;base64,'+'a'.repeat(750000)]) {
  await assert.rejects(h.provider.chat({authMode:'chatgpt',accountId,model:'fixture'},{},{messages:[{role:'user',content:[{type:'image_url',image_url:{url}}]}]}),error=>error.code==='chat_input_invalid');
 }
 assert.equal(rpc.calls.filter(call=>call.method==='turn/start').length,0);
});

test('cancellation reaches account validation and thread creation before turn listeners exist',async t=>{
 for(const phase of ['account/read','thread/start']){
  const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt'};
  const accountId=(await h.auth.status()).activeAccountId,original=rpc.request,controller=new AbortController();
  rpc.request=async(method,params,options)=>{
   if(method!==phase)return original(method,params);
   assert.equal(options?.signal,controller.signal,'abort signal must reach '+phase);
   controller.abort();throw new DOMException('Cancelled','AbortError');
  };
  await assert.rejects(h.provider.testConnection({authMode:'chatgpt',accountId,model:'fixture'},{},controller.signal),e=>e.name==='AbortError');
 }
});
test('terminal notification completes even if turn start response is delayed',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt'};
 const accountId=(await h.auth.status()).activeAccountId,original=rpc.request;let release;
 rpc.request=async(method,params,options)=>{
  if(method!=='turn/start')return original(method,params,options);
  queueMicrotask(()=>rpc.emit('notification','turn/completed',{threadId:'fixture-thread',turn:{id:'early',status:'completed'}}));
  return new Promise(resolve=>release=()=>resolve({turn:{id:'early'}}));
 };
 const running=h.provider.testConnection({authMode:'chatgpt',accountId,model:'fixture'},{});
 const timely=await Promise.race([running.then(()=>true),new Promise(resolve=>setTimeout(()=>resolve(false),100))]);
 release();await running;assert.equal(timely,true);
});

test('closed subscription clients are recreated for a retry on the same account',async t=>{
 const h=await harness(t);await h.auth.begin();const first=h.clients[0];first.account={type:'chatgpt'};
 const accountId=(await h.auth.status()).activeAccountId;
 await first.close();
 await assert.rejects(h.provider.listModels({authMode:'chatgpt',accountId},{}),e=>e.code==='chatgpt_login_required');
 h.clients[1].account={type:'chatgpt'};
 assert.equal(h.clients.length,2);
 assert.equal((await h.provider.listModels({authMode:'chatgpt',accountId},{})).status,'available');
});
test('completed turn cleanup uses a short deadline instead of blocking the next task',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt'};
 const accountId=(await h.auth.status()).activeAccountId,original=rpc.request;let deadline;
 rpc.request=async(method,params,options)=>{
  if(method==='thread/unsubscribe')deadline=options?.timeoutMs;
  return original(method,params);
 };
 await h.provider.testConnection({authMode:'chatgpt',accountId,model:'fixture'},{});
 assert.ok(deadline>0&&deadline<=2000);
});

test('login completion arriving before login start response is recovered',async t=>{
 const h=await harness(t);await h.auth.begin();const rpc=h.clients[0];rpc.account={type:'chatgpt'};
 const id=(await h.auth.status()).activeAccountId,original=rpc.request;
 rpc.request=async(method,params)=>{
  if(method==='account/login/start'){
   rpc.account={type:'chatgpt'};
   rpc.emit('notification','account/login/completed',{loginId:'fixture-login',success:true});
  }
  return original(method,params);
 };
 await h.auth.begin({accountId:id});assert.equal((await h.auth.status()).status,'connected');
});
