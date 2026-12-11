import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createCodexRpc} from '../server/codex-rpc.mjs';
import {openBrowser} from '../server/main.mjs';

async function rpcFixture(t){
 const home=await mkdtemp(path.join(os.tmpdir(),'mindstellar-recovery-'));
 const child=new EventEmitter();child.exitCode=null;child.killed=false;
 child.stdout=new EventEmitter();child.stdout.setEncoding=()=>{};
 child.stderr={resume(){}};child.stdin=new EventEmitter();child.stdin.writable=true;
 child.stdin.write=line=>{const request=JSON.parse(line);if(request.method==='initialize')queueMicrotask(()=>child.stdout.emit('data',JSON.stringify({id:request.id,result:{}})+'\n'));};
 child.stdin.end=()=>{};child.kill=()=>{child.killed=true;child.exitCode=0;child.emit('close');};
 const rpc=await createCodexRpc({home,spawnProcess:()=>child,timeoutMs:30,closeTimeoutMs:20});
 t.after(async()=>{child.kill();await rpc.close();await rm(home,{recursive:true,force:true});});
 return {rpc,child};
}
test('timed out RPC retires its process so the next action can create a fresh client',async t=>{
 const {rpc,child}=await rpcFixture(t);
 await assert.rejects(rpc.request('thread/start'),e=>e.code==='codex_request_timeout');
 assert.equal(rpc.closed,true);assert.equal(child.killed,true);
});
test('aborted RPC rejects promptly and retires work with unknown server outcome',async t=>{
 const {rpc,child}=await rpcFixture(t),controller=new AbortController();
 const request=rpc.request('thread/start',{}, {signal:controller.signal});controller.abort();
 await assert.rejects(request,e=>e.name==='AbortError');assert.equal(rpc.closed,true);assert.equal(child.killed,true);
});
test('browser launch resolves when the launcher starts without waiting for browser exit',async()=>{
 const child=new EventEmitter();child.unref=()=>{};
 const launched=openBrowser('https://auth.openai.com/authorize',()=>{queueMicrotask(()=>child.emit('spawn'));return child;});
 const result=await Promise.race([launched.then(()=>true),new Promise(resolve=>setTimeout(()=>resolve(false),100))]);
 assert.equal(result,true);
});

import {createCodexAccounts} from '../server/codex-accounts.mjs';
function authFixture(t){
 const clients=[],calls=[];let handler,initializing;
 const auth=createCodexAccounts({root:path.join(os.tmpdir(),'mindstellar-auth-memory-fixture'),vault:{load:async()=>null,save:async()=>{}},openBrowser:async()=>{},createClient:async options=>{
  if(initializing)await initializing(options);
  const rpc=new EventEmitter();rpc.closed=false;rpc.close=async()=>{rpc.closed=true;};
  rpc.request=async(method,params,options)=>{calls.push({method,params,options});if(handler){const result=handler(method,params,options,rpc);if(result!==undefined)return result;}if(method==='account/login/start')return {type:'chatgpt',loginId:'memory-login',authUrl:'https://auth.openai.com/authorize'};if(method==='account/read')return {account:null};return {};};clients.push(rpc);return rpc;
 }});t.after(()=>auth.close());return {auth,clients,calls,setHandler(fn){handler=fn;},setInitializing(fn){initializing=fn;}};
}
function stalled(){let enter,release;const ready=new Promise(resolve=>enter=resolve);return {ready,wait(signal){enter();return new Promise((resolve,reject)=>{release=()=>resolve({account:null});if(signal?.aborted)reject(new DOMException('Cancelled','AbortError'));else signal?.addEventListener('abort',()=>reject(new DOMException('Cancelled','AbortError')),{once:true});});},release(){release?.();}};}
async function timely(promise){return Promise.race([promise.then(()=>true,()=>true),new Promise(resolve=>setTimeout(()=>resolve(false),100))]);}
test('auth cancellation interrupts queued status polling before its RPC deadline',async t=>{
 const h=authFixture(t);await h.auth.begin();const blocked=stalled();h.setHandler((method,params,options)=>method==='account/read'?blocked.wait(options?.signal):undefined);
 const polling=h.auth.status().catch(error=>error);await blocked.ready;const cancelling=h.auth.cancel();const fast=await timely(cancelling);blocked.release();await polling;await cancelling;assert.equal(fast,true);assert.notEqual((await h.auth.status()).status,'pending');
});
test('failed status clears pending while keeping the profile addressable for retry',async t=>{
 const h=authFixture(t);await h.auth.begin();h.setHandler(method=>{if(method==='account/read')throw Object.assign(new Error('timeout'),{code:'codex_request_timeout'});});
 await assert.rejects(h.auth.status(),e=>e.code==='codex_request_timeout');h.setHandler(undefined);
 const status=await h.auth.status();assert.equal(status.status,'failed');assert.equal(status.accounts.length,1);assert.equal(status.error,'codex_request_timeout');
 assert.equal((await h.auth.begin({accountId:status.accounts[0].id})).status,'pending');
});
test('auth cancellation also interrupts initialization before a login id exists',async t=>{
 const h=authFixture(t),blocked=stalled();h.setInitializing(options=>blocked.wait(options.signal));
 const beginning=h.auth.begin().catch(error=>error);await blocked.ready;const cancelling=h.auth.cancel();const fast=await timely(cancelling);blocked.release();await beginning;await cancelling;assert.equal(fast,true);assert.notEqual((await h.auth.status()).status,'pending');
});
test('cancelling after a successful login notification preserves the authorized profile',async t=>{
 const h=authFixture(t);await h.auth.begin();h.clients[0].emit('notification','account/login/completed',{loginId:'memory-login',success:true});
 h.setHandler(method=>method==='account/read'?{account:{type:'chatgpt',planType:'plus'}}:undefined);
 const status=await h.auth.cancel();assert.equal(status.status,'connected');assert.equal(status.accounts.length,1);assert.equal(h.calls.some(call=>call.method==='account/logout'),false);
});
test('login cancellation and logout cleanup use bounded request deadlines',async t=>{
 const h=authFixture(t);await h.auth.begin();await h.auth.cancel();
 for(const method of ['account/login/cancel','account/logout']){const call=h.calls.find(call=>call.method===method);assert.ok(call?.options?.timeoutMs>0&&call.options.timeoutMs<=2000,method);}
});

test('registry forwards the status request signal to the subscription account manager',async()=>{
 const {createAdvisorConnection}=await import('../modules/ai-advisor-connection.mjs');
 const controller=new AbortController();let seen;
 const connection=createAdvisorConnection({backgroundEnabled:false,auth:{close:async()=>{},status:async options=>{seen=options.signal;return {status:'pending',accounts:[]};}}});
 try{await connection.request({action:'authStatus',payload:{signal:controller.signal}});assert.equal(seen,controller.signal);}finally{await connection.close();}
});
test('failed logout cleanup retains an addressable profile instead of reporting a clean cancellation',async t=>{
 const h=authFixture(t);await h.auth.begin();h.setHandler(method=>{if(method==='account/logout')throw Object.assign(new Error('timeout'),{code:'codex_request_timeout'});});
 await assert.rejects(h.auth.cancel(),e=>e.code==='codex_request_timeout');
 const state=await h.auth.status();assert.equal(state.status,'failed');assert.equal(state.accounts.length,1);assert.equal(state.accounts[0].signedIn,false);
});

test('generated Codex configuration enables system proxy in the actual features table',async t=>{
 const {rpc}=await rpcFixture(t),config=await readFile(path.join(rpc.home,'config.toml'),'utf8');
 const sections=config.split('[features]');
 assert.doesNotMatch(sections[0],/^respect_system_proxy\s*=/m);
 assert.match(sections[1],/^respect_system_proxy\s*=\s*true$/m);
});
