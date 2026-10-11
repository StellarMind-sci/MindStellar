import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createAdvisorDefaults,normalizeAdvisorData} from '../modules/ai-advisor-domain.mjs';
import {createAdvisorTransport} from '../modules/ai-advisor-transport.mjs';
function fixture(){
 let state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults(),tasks:[],sessions:[],events:[]};
 const calls=[],transport=createAdvisorTransport({native:null,fetch:async(url,init)=>{calls.push({url,body:init.body,authorization:init.headers.Authorization});return Response.json({choices:[{message:{content:'Hello'}}]});}});
 const source={getState:()=>state,commit:async mutate=>{const draft=structuredClone(state);mutate(draft);state=draft;return state;},today:()=> '2026-10-09'};
 return {service:createAdvisorService(source,{transport,autoSync:false}),transport,calls,state:()=>state};
}
test('service model selection preserves connection identity into actual model invocation',async()=>{
 const f=fixture();try{
  const ds=await f.service.configure({providerId:'deepseek',model:'ds-fixture'},'fixture-ds-key');
  await f.service.configure({providerId:'zai',region:'cn',model:'glm-fixture'},'fixture-glm-key');
  assert.equal(typeof f.service.selectConnection,'function');
  await f.service.selectConnection({connectionId:ds.connectionId,model:'ds-fixture'});
  assert.equal(f.service.getData().config.connectionId,ds.connectionId);
  await f.service.send('Hello');assert.equal(f.calls.at(-1).authorization,'Bearer fixture-ds-key');
  assert.equal((await f.service.connections()).connections.length,2);
  assert.ok(!JSON.stringify(f.state()).includes('fixture-ds-key'));
 }finally{f.service.dispose();}
});
test('a rejected new provider key never revokes the existing saved connection',async()=>{
 const f=fixture();try{
  await f.service.configure({providerId:'deepseek',model:'ds-fixture'},'fixture-ds-key');
  await assert.rejects(f.service.configure({providerId:'zai',region:'cn',model:'glm-fixture'},''));
  assert.equal((await f.transport.connections()).connections.length,1);
  await f.transport.testConnection();assert.equal(f.calls.at(-1).authorization,'Bearer fixture-ds-key');
 }finally{f.service.dispose();}
});
test('public state normalization retains connection identity but strips credentials',()=>{
 const result=normalizeAdvisorData({config:{connectionId:'fixture-connection',apiKey:'fixture-private'}});
 assert.equal(result.config.connectionId,'fixture-connection');assert.equal(JSON.stringify(result).includes('fixture-private'),false);
});
test('opening a fresh page restores the backend selected model into the advisor config',async()=>{
 const f=fixture();try{const saved=await f.service.configure({providerId:'deepseek',model:'ds-fixture'},'fixture-ds-key');
  // Use a second mutable frontend state, sharing only the backend transport.
  let state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};const second=createAdvisorService({getState:()=>state,commit:async mutate=>{const next=structuredClone(state);mutate(next);state=next;}},{transport:f.transport,autoSync:false});
  try{await second.status();assert.equal(second.getData().config.model,'ds-fixture');assert.equal(second.getData().config.connectionId,saved.connectionId);}finally{second.dispose();}
 }finally{f.service.dispose();}
});

test('switching saved connections restores only their own STT endpoint and retains ordinary chat routing',async()=>{
 const f=fixture();try{
  const a=await f.service.configure({providerId:'deepseek',model:'a'},'fixture-a');
  await f.service.configureStt({...f.service.getData().config.voice,stt:{mode:'model',baseUrl:'https://stt-a.example/v1',model:'a-stt'}},'fixture-stt-a');
  await f.service.configure({providerId:'zai',model:'b'},'fixture-b');
  await f.service.configureStt({...f.service.getData().config.voice,stt:{mode:'model',baseUrl:'https://stt-b.example/v1',model:'b-stt'}},'fixture-stt-b');
  await f.service.selectConnection({connectionId:a.connectionId,model:'a'});
  assert.equal(f.service.getData().config.voice.stt.baseUrl,'https://stt-a.example/v1');assert.equal(f.service.getData().config.voice.stt.model,'a-stt');
  await f.service.send('Hi');assert.equal(f.calls.at(-1).authorization,'Bearer fixture-a');
 }finally{f.service.dispose();}
});

test('testing a saved inactive connection never verifies the active model',async()=>{
 const f=fixture();try{
  const ds=await f.service.configure({providerId:'deepseek',model:'ds-fixture'},'fixture-ds-key');
  const oa=await f.service.configure({providerId:'openai',model:'oa-fixture'},'fixture-oa-key');
  await f.service.testConnection({...ds.config,connectionId:ds.connectionId});
  assert.equal(f.service.getData().config.connectionId,oa.connectionId);
  assert.equal(f.service.getData().config.connection.status,'configured');
 }finally{f.service.dispose();}
});
