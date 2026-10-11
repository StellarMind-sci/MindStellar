import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorConnection} from '../modules/ai-advisor-connection.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
import {normalizeProviderConfig} from '../modules/ai-provider-catalog.mjs';
import {createBackgroundWorker} from '../modules/ai-advisor-background.mjs';

function activeRecord(saved){
 assert.equal(saved?.version,2,'registry snapshots must use version 2');
 assert.ok(Array.isArray(saved.records),'registry snapshots must contain connection records');
 assert.ok(saved.activeConnectionId,'registry snapshots must identify the active connection');
 const active=saved.records.find(row=>row.connectionId===saved.activeConnectionId);
 assert.ok(active?.record,'the active connection must have a persisted record');
 return active.record;
}

test('background snapshot refresh does not cancel an unrelated foreground connection test',async t=>{
 let release;const provider={testConnection:async(_config,_credential,signal)=>{await new Promise(resolve=>{release=resolve;});if(signal.aborted)throw new DOMException('Cancelled','AbortError');return {ok:true};}};
 const connection=createAdvisorConnection({provider});t.after(()=>connection.close());
 await connection.request({action:'configure',payload:{config:{providerId:'deepseek',model:'m'},credential:'fixture'}});
 const pending=connection.request({action:'testConnection'});while(!release)await new Promise(resolve=>setTimeout(resolve,0));
 const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};
 await connection.request({action:'syncBackground',payload:{state,enabled:false,jobs:[]}});release();
 assert.equal((await pending).ok,true);assert.equal((await connection.request({action:'status'})).connected,true);
});

test('native persisted configuration restarts as configured, not falsely verified',async t=>{
 let saved={config:{providerId:'deepseek',protocol:'openai',baseUrl:'https://api.deepseek.com',model:'m',authMode:'apiKey',maxTokens:1024},credential:{apiKey:'fixture'}};
 const connection=createAdvisorConnection({persistent:true,runtime:'desktop',vault:{load:async()=>structuredClone(saved),save:async value=>{saved=value;},clear:async()=>{saved=null;}}});t.after(()=>connection.close());
 const state=await connection.request({action:'status'});assert.equal(state.configured,true);assert.equal(state.connected,false);assert.equal(state.connectionStatus,'configured');assert.ok(!JSON.stringify(state).includes('fixture'));
});

test('switching provider cannot reuse another provider key',async t=>{
 const requests=[];const connection=createAdvisorConnection({fetch:async(url,init)=>{requests.push({url,init});return Response.json({data:[]});}});t.after(()=>connection.close());
 const configured=await connection.request({action:'configure',payload:{config:{providerId:'deepseek',model:'m'},credential:'deepseek-private'}});
 await assert.rejects(connection.request({action:'configure',payload:{config:{connectionId:configured.connectionId,providerId:'openai',model:'m'}}}),/provider_credentials_rejected/);
 assert.equal(requests.length,0);
});

test('encrypted-runtime restart restores queued proposals and deduplicates completed jobs',async t=>{
 let saved=null,calls=0;const vault={load:async()=>structuredClone(saved),save:async value=>{saved=structuredClone(value);},clear:async()=>{saved=null;}};
 const provider={chat:async()=>{calls++;return {text:'MEANINGFUL_CHANGE: review',toolCalls:[],usage:{totalTokens:3}};}};
 const first=createAdvisorConnection({vault,provider,persistent:true,tickMs:25});
 await first.request({action:'configure',payload:{config:{providerId:'deepseek',model:'m'},credential:'fixture'}});
 const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.permissions.learning=true;
 const payload={state,enabled:true,jobs:[{id:'restart-job',title:'Review',prompt:'review',status:'active',schedule:{type:'once',at:new Date(0).toISOString()}}]};
 await first.request({action:'syncBackground',payload});
 let original;for(let i=0;i<100;i++){original=(await first.request({action:'pollBackground'})).results[0];if(original)break;await new Promise(resolve=>setTimeout(resolve,10));}
 assert.ok(original,'proposal must be queued before closing');await first.close();
 const next=createAdvisorConnection({vault,provider,persistent:true,tickMs:25});t.after(()=>next.close());
 const restored=await next.request({action:'pollBackground'});assert.equal(restored.results[0]?.id,original.id);assert.equal(restored.backgroundRunning,true);
 await next.request({action:'syncBackground',payload});await new Promise(resolve=>setTimeout(resolve,100));assert.equal(calls,1);
 await next.request({action:'pollBackground',payload:{ackIds:[original.id]}});assert.equal((await next.request({action:'pollBackground'})).results.length,0);
});

test('revoking health access removes historical background events from encrypted snapshots',async t=>{
 let saved=null;const vault={load:async()=>structuredClone(saved),save:async value=>{saved=structuredClone(value);},clear:async()=>{saved=null;}};
 const connection=createAdvisorConnection({vault,tickMs:10000});t.after(()=>connection.close());
 await connection.request({action:'configure',payload:{config:{providerId:'deepseek',model:'m'},credential:'fixture'}});
 const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.permissions.health=true;
 await connection.request({action:'syncBackground',payload:{state,enabled:true,jobs:[],events:[{id:'health-private-event',type:'health.logged',text:'sensitive-health-fixture'}]}});
 state.aiAdvisor.config.permissions.health=false;await connection.request({action:'syncBackground',payload:{state,enabled:true,jobs:[],events:[]}});
 assert.equal(JSON.stringify(activeRecord(saved).background).includes('sensitive-health-fixture'),false);
});

test('uninstall signs out every saved account even if first remote revocation is unconfirmed',async t=>{
 const signedOut=[];const auth={status:async()=>({accounts:[{id:'first'},{id:'second'},{id:'third'}]}),cancel:async()=>{},signOut:async({accountId})=>{signedOut.push(accountId);return {remoteRevocationConfirmed:accountId!=='first'};},close:async()=>{}};
 const connection=createAdvisorConnection({auth});t.after(()=>connection.close());
 const result=await connection.request({action:'uninstall'});assert.deepEqual(signedOut,['first','second','third']);assert.equal(result.remoteRevocationConfirmed,false);assert.equal(result.credentialsRevoked,true);
});

test('credential rejection during model discovery clears the previously verified runtime state',async t=>{
 const provider={testConnection:async()=>({ok:true}),listModels:async()=>{throw Object.assign(new Error('raw fixture detail'),{code:'provider_credentials_rejected'});}};
 const connection=createAdvisorConnection({provider});t.after(()=>connection.close());
 await connection.request({action:'configure',payload:{config:{providerId:'deepseek',model:'m'},credential:'fixture'}});await connection.request({action:'testConnection'});
 await assert.rejects(connection.request({action:'listModels'}));const status=await connection.request({action:'status'});assert.equal(status.connected,false);assert.equal(status.connectionStatus,'failed');assert.equal(status.error,'provider_credentials_rejected');
});

test('new events in denied categories never enter the persisted background projection',async t=>{
 let saved=null;const vault={load:async()=>structuredClone(saved),save:async value=>{saved=structuredClone(value);},clear:async()=>{saved=null;}};
 const connection=createAdvisorConnection({vault,tickMs:10000});t.after(()=>connection.close());await connection.request({action:'configure',payload:{config:{providerId:'deepseek',model:'m'},credential:'fixture'}});
 const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.permissions.health=false;state.aiAdvisor.config.permissions.learning=true;
 await connection.request({action:'syncBackground',payload:{state,enabled:true,jobs:[],events:[{id:'denied',type:'health.recorded',note:'private-new-health'},{id:'allowed',type:'task.created',arbitrary:'unnecessary-private-field'}]}});
 const record=activeRecord(saved);
 assert.equal(JSON.stringify(record.background.events).includes('private-new-health'),false);assert.equal(JSON.stringify(record.background.events).includes('unnecessary-private-field'),false);assert.deepEqual(record.background.events,[{id:'allowed',type:'task.created'}]);
});

test('changing only the STT destination retains pending model proposals and completed trigger marks',async t=>{
 const config=normalizeProviderConfig({providerId:'deepseek',model:'m',stt:{endpoint:'https://old-stt.example/v1',model:'s'}});
 const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};
 let saved={config,credential:{apiKey:'fixture-model',sttApiKey:'fixture-old-stt'},background:{version:1,enabled:true,state,events:[]},queue:[{id:'pending-proposal',triggerId:'already-done',status:'ready',text:'Review',toolCalls:[]}],marks:{'already-done':true}};
 const vault={load:async()=>structuredClone(saved),save:async value=>{saved=structuredClone(value);},clear:async()=>{saved=null;}};
 const connection=createAdvisorConnection({vault,persistent:true,tickMs:10000});t.after(()=>connection.close());
 const {activeConnectionId}=await connection.request({action:'status'});assert.ok(activeConnectionId);
 await connection.request({action:'configure',payload:{config:{...config,connectionId:activeConnectionId,stt:{endpoint:'https://new-stt.example/v1',model:'s'}},credential:{sttApiKey:'fixture-new-stt'}}});
 assert.equal((await connection.request({action:'pollBackground'})).results[0]?.id,'pending-proposal');
 assert.equal(saved.activeConnectionId,activeConnectionId);assert.equal(saved.records.length,1);
 const record=activeRecord(saved);assert.equal(record.marks['already-done'],true);assert.equal(record.credential.apiKey,'fixture-model');assert.equal(record.credential.sttApiKey,'fixture-new-stt');
});

test('HTTP 403 during model discovery clears an earlier verified runtime connection',async t=>{
 let denied=false;
 const connection=createAdvisorConnection({fetch:async url=>url.endsWith('/models')&&denied?Response.json({error:{message:'private fixture detail'}},{status:403}):Response.json({choices:[{message:{content:'OK'}}]})});t.after(()=>connection.close());
 await connection.request({action:'configure',payload:{config:{providerId:'deepseek',model:'m'},credential:'fixture'}});await connection.request({action:'testConnection'});denied=true;
 await assert.rejects(connection.request({action:'listModels'}),error=>error.code==='provider_permission_denied');
 const status=await connection.request({action:'status'});assert.equal(status.connected,false);assert.equal(status.connectionStatus,'failed');assert.equal(status.error,'provider_permission_denied');
});

test('restoring old snapshots reprojects denied events before starting or merging background work',async t=>{
 const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.permissions.health=false;state.aiAdvisor.config.permissions.learning=true;
 let saved={config:normalizeProviderConfig({providerId:'deepseek',model:'m'}),credential:{apiKey:'fixture'},background:{version:1,enabled:true,state,events:[{id:'denied',type:'health.logged',note:'PRIVATE_OLD_HEALTH'},{id:'allowed',type:'task.created',note:'PRIVATE_EXTRA_FIELD'}]},queue:[],marks:{}};
 const vault={load:async()=>structuredClone(saved),save:async value=>{saved=structuredClone(value);},clear:async()=>{saved=null;}};
 const connection=createAdvisorConnection({vault,tickMs:10000});t.after(()=>connection.close());await connection.request({action:'status'});
 assert.deepEqual(activeRecord(saved).background.events,[{type:'task.created',id:'allowed'}],'restored data must be sanitized and persisted before scheduling');
 await connection.request({action:'syncBackground',payload:{state,enabled:true,jobs:[],events:[]}});assert.deepEqual(activeRecord(saved).background.events,[{type:'task.created',id:'allowed'}]);assert.ok(!JSON.stringify(saved).includes('PRIVATE_'));
});

test('merging an older background snapshot projects all retained events through current permissions',()=>{
 const worker=createBackgroundWorker(),state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.permissions.health=false;state.aiAdvisor.config.permissions.learning=true;
 const previous=worker.snapshot({state,enabled:true});previous.events=[{type:'health.logged',id:'denied',note:'PRIVATE_HEALTH'},{type:'task.created',id:'allowed',note:'PRIVATE_EXTRA'}];
 const merged=worker.merge(previous,worker.snapshot({state,enabled:true,events:[]}));assert.deepEqual(merged.events,[{type:'task.created',id:'allowed'}]);
});
