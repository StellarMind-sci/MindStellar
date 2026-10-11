import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorTransport} from '../modules/ai-advisor-transport.mjs';

test('standalone page configures providers directly without pairing or a loopback helper',async()=>{
 const requests=[];
 const api=createAdvisorTransport({native:null,fetch:async(url,init)=>{
  requests.push({url,init});
  return Response.json(url.endsWith('/models')?{data:[{id:'deepseek-chat'}]}:{choices:[{message:{content:'OK'}}]});
 }});
 const empty=await api.status();assert.equal(empty.configured,false);assert.equal(empty.connected,false);
 const saved=await api.configure({providerId:'deepseek',model:'deepseek-chat'},'fixture-private-key');
 assert.equal(saved.credentialStored,false);
 assert.equal((await api.status()).connected,false,'saving credentials is not successful model inference');
 assert.equal((await api.listModels()).models[0].id,'deepseek-chat');
 assert.equal((await api.testConnection()).ok,true);assert.equal((await api.status()).connected,true);
 assert.ok(requests.every(r=>r.url.startsWith('https://api.deepseek.com/')));
 assert.equal(requests[0].init.headers.Authorization,'Bearer fixture-private-key');
 assert.equal(typeof api.setPairingCode,'undefined');assert.ok(!JSON.stringify(api).includes('fixture-private-key'));
 await api.disconnect();assert.equal((await api.status()).configured,false);
 await assert.rejects(api.listModels(),e=>e.code==='not_configured');
});

test('failed direct inference exposes safe reason and cannot keep a connected indicator',async()=>{
 let fail=false;
 const api=createAdvisorTransport({native:null,fetch:async()=>fail?Response.json({error:{message:'fixture-private-key'}},{status:401}):Response.json({choices:[{message:{content:'OK'}}]})});
 await api.configure({providerId:'deepseek',model:'deepseek-chat'},'fixture-private-key');await api.testConnection();fail=true;
 await assert.rejects(api.testConnection(),e=>e.code==='provider_credentials_rejected'&&!e.message.includes('fixture-private-key'));
 const state=await api.status();assert.equal(state.connected,false);assert.equal(state.connectionStatus,'failed');assert.equal(state.error,'provider_credentials_rejected');
});

test('desktop native bridge can start official ChatGPT login without an intermediate helper',async()=>{
 const requests=[];const api=createAdvisorTransport({native:{request:async input=>{requests.push(input);return {status:'pending'};}}});
 assert.equal((await api.authBegin()).status,'pending');assert.deepEqual(requests,[{action:'authBegin',payload:{}}]);
});

test('HTML login limitation is explicit and does not contact a removed helper',async()=>{
 const api=createAdvisorTransport({native:null,fetch:async()=>{throw new Error('must not fetch');}});
 await assert.rejects(api.authBegin(),e=>e.code==='chatgpt_runtime_required');
});
