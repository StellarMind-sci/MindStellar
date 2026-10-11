import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorConnection} from '../modules/ai-advisor-connection.mjs';
import {normalizeProviderConfig} from '../modules/ai-provider-catalog.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';

const config={providerId:'deepseek',model:'fixture-model'};
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const settle=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate);};
const outcome=promise=>promise.then(value=>({value}),error=>({error}));
function state(){const value={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};value.aiAdvisor.config.permissions.learning=true;return value;}
const syncPayload=connectionId=>({connectionId,state:state(),enabled:false,jobs:[],events:[]});
function vaultFixture(initial=null){
 let saved=structuredClone(initial),gate=null,failure=null;
 return {
  load:async()=>structuredClone(saved),
  save:async value=>{if(gate?.predicate(value)){const current=gate;gate=null;current.entered.resolve();await current.release.promise;}if(failure?.(value)){failure=null;throw new Error('fixture_write_failed');}saved=structuredClone(value);},
  clear:async()=>{saved=null;},read:()=>structuredClone(saved),
  block(predicate){const entered=deferred(),release=deferred();gate={predicate,entered,release};return {entered:entered.promise,release:release.resolve};},
  fail(predicate=()=>true){failure=predicate;}
 };
}
function savedProfile(providerConfig=config){
 const background={version:1,enabled:true,state:state(),events:[]};
 return {version:2,activeConnectionId:'fixture-A',records:[{connectionId:'fixture-A',record:{config:normalizeProviderConfig(providerConfig),credential:{apiKey:'fake-old'},background,queue:[{id:'pending-result',triggerId:'already-done',text:'Pending',toolCalls:[]}],marks:{'already-done':true}},models:[],modelsObservedAt:null}]};
}
const providerFixture=()=>({testConnection:async()=>({ok:true}),chat:async()=>({text:'Fixture',toolCalls:[],usage:null})});

test('background sync queued behind a key replacement reads the newly committed credential',{timeout:5000},async t=>{
 const vault=vaultFixture(),api=createAdvisorConnection({vault});t.after(()=>api.close());
 const first=await api.request({action:'configure',payload:{config,credential:'fake-old'}});
 const gate=vault.block(value=>value.records[0]?.record.credential.apiKey==='fake-new');t.after(gate.release);
 const changing=outcome(api.request({action:'configure',payload:{config:{...config,connectionId:first.connectionId},credential:'fake-new'}}));
 await gate.entered;const syncing=outcome(api.request({action:'syncBackground',payload:syncPayload(first.connectionId)}));
 await settle();gate.release();assert.equal((await changing).error,undefined);assert.equal((await syncing).error,undefined);
 assert.equal(vault.read().records[0].record.credential.apiKey,'fake-new');
});

test('disconnect racing background sync cannot restore a deleted key, including after restart',{timeout:5000},async t=>{
 const vault=vaultFixture();let api=createAdvisorConnection({vault});t.after(()=>api.close());
 const first=await api.request({action:'configure',payload:{config,credential:'fake-deleted'}});
 const gate=vault.block(value=>value.records.length===0);t.after(gate.release);
 const removing=outcome(api.request({action:'disconnect',payload:{connectionId:first.connectionId}}));
 await gate.entered;const syncing=outcome(api.request({action:'syncBackground',payload:syncPayload(first.connectionId)}));
 await settle();gate.release();assert.equal((await removing).error,undefined);await syncing;
 assert.equal(vault.read().records.length,0);await api.close();api=createAdvisorConnection({vault});
 const status=await api.request({action:'status'});assert.equal(status.configured,false);assert.equal(status.connections.length,0);
});

test('initial engine sanitization cannot recreate a record during account sign-out',{timeout:5000},async t=>{
 const profile=savedProfile({providerId:'openai',authMode:'chatgpt',accountId:'account-A',model:'fixture-plan'});
 profile.records[0].record.credential={};const vault=vaultFixture(profile);
 const auth={status:async()=>({activeAccountId:'account-A',accounts:[]}),signOut:async()=>({remoteRevocationConfirmed:true}),close:async()=>{}};
 const api=createAdvisorConnection({vault,auth});t.after(()=>api.close());
 const gate=vault.block(value=>value.records.length===0);t.after(gate.release);
 const removing=outcome(api.request({action:'authSignOut',payload:{accountId:'account-A'}}));
 await gate.entered;const opening=outcome(api.request({action:'status'}));await settle();gate.release();
 assert.equal((await removing).error,undefined);await opening;assert.equal(vault.read().records.length,0);
});

test('new API keys for the same provider remain separately addressable across restart',async t=>{
 const vault=vaultFixture(),seen=[],provider={testConnection:async(_config,credential)=>{seen.push(credential.apiKey);return {ok:true};}};
 let api=createAdvisorConnection({vault,provider});t.after(()=>api.close());
 const first=await api.request({action:'configure',payload:{config,credential:'fake-account-A'}});
 const second=await api.request({action:'configure',payload:{config,credential:'fake-account-B'}});
 assert.notEqual(first.connectionId,second.connectionId);assert.equal(vault.read().records.length,2);
 await api.close();api=createAdvisorConnection({vault,provider});
 await api.request({action:'testConnection',payload:{connectionId:first.connectionId}});
 await api.request({action:'testConnection',payload:{connectionId:second.connectionId}});
 assert.deepEqual(seen,['fake-account-A','fake-account-B']);
 await api.request({action:'configure',payload:{config:{...config,connectionId:second.connectionId},credential:'fake-account-B-new'}});
 assert.equal(vault.read().records.length,2);assert.equal(vault.read().records.find(row=>row.connectionId===first.connectionId).record.credential.apiKey,'fake-account-A');
});

test('credential-free legacy STT edits reuse a unique matching record',async t=>{
 const vault=vaultFixture(),api=createAdvisorConnection({vault});t.after(()=>api.close());
 const first=await api.request({action:'configure',payload:{config,credential:'fake-account-A'}});
 const edit=await api.request({action:'configure',payload:{config:{...config,stt:{endpoint:'https://stt.example/v1',model:'fixture-stt'}},credential:{sttApiKey:'fake-stt'}}});
 assert.equal(edit.connectionId,first.connectionId);assert.equal(vault.read().records.length,1);assert.equal(vault.read().records[0].record.credential.apiKey,'fake-account-A');
});

test('ambiguous credential-free edits and configuration-only invocations never guess an account',async t=>{
 const profile=savedProfile();profile.records.push({...structuredClone(profile.records[0]),connectionId:'fixture-B'});profile.records[1].record.credential.apiKey='fake-account-B';
 const vault=vaultFixture(profile),api=createAdvisorConnection({vault});t.after(()=>api.close());
 await assert.rejects(api.request({action:'configure',payload:{config}}),error=>error.code==='configuration_mismatch');
 await assert.rejects(api.request({action:'testConnection',payload:{config}}),error=>error.code==='configuration_mismatch');
 assert.deepEqual(vault.read().records.map(row=>row.record.credential.apiKey),['fake-old','fake-account-B']);
});

for(const model of ['fixture-model','fixture-new-model'])test('selecting '+model+' preserves pending results, jobs and completion marks',async t=>{
 const vault=vaultFixture(savedProfile()),api=createAdvisorConnection({vault,provider:providerFixture(),tickMs:10000});t.after(()=>api.close());
 await api.request({action:'status'});await api.request({action:'testConnection'});const before=vault.read().records[0].record;
 const selected=await api.request({action:'selectConnection',payload:{connectionId:'fixture-A',model}});
 assert.equal(selected.config.model,model);assert.equal((await api.request({action:'pollBackground'})).results[0]?.id,'pending-result');
 const after=vault.read().records[0].record;assert.deepEqual(after.marks,before.marks);assert.deepEqual(after.background,before.background);
 if(model==='fixture-model')assert.equal(selected.connected,true);else assert.equal(selected.connected,false);
});

test('switching does not execute a completed once-job again',{timeout:5000},async t=>{
 const vault=vaultFixture();let calls=0;const api=createAdvisorConnection({vault,tickMs:25,provider:{chat:async()=>{calls++;return {text:'MEANINGFUL_CHANGE: Fixture',toolCalls:[],usage:null};}}});t.after(()=>api.close());
 const first=await api.request({action:'configure',payload:{config,credential:'fake-A'}});
 const payload={connectionId:first.connectionId,state:state(),enabled:true,jobs:[{id:'once-job',title:'Fixture',prompt:'review',status:'active',schedule:{type:'once',at:new Date(0).toISOString()}}]};
 await api.request({action:'syncBackground',payload});
 for(let i=0;i<100&&!vault.read().records[0].record.queue?.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(calls,1);assert.equal(vault.read().records[0].record.queue.length,1);
 await api.request({action:'configure',payload:{config:{providerId:'zai',model:'fixture-other'},credential:'fake-B'}});
 await api.request({action:'selectConnection',payload:{connectionId:first.connectionId,model:'fixture-model'}});
 await api.request({action:'syncBackground',payload});await new Promise(resolve=>setTimeout(resolve,100));assert.equal(calls,1);
});

test('activating another connection leaves an addressed request on inactive A alive',{timeout:5000},async t=>{
 const entered=deferred(),release=deferred();let signal;
 const provider={testConnection:async(_config,_credential,value)=>{signal=value;entered.resolve();await release.promise;return {ok:true};}};
 const api=createAdvisorConnection({provider});t.after(()=>api.close());t.after(release.resolve);
 const first=await api.request({action:'configure',payload:{config,credential:'fake-A'}});
 await api.request({action:'configure',payload:{config:{providerId:'zai',model:'fixture-B'},credential:'fake-B'}});
 const pending=outcome(api.request({action:'testConnection',payload:{connectionId:first.connectionId}}));await entered.promise;
 await api.request({action:'configure',payload:{config:{providerId:'openrouter',model:'fixture-C'},credential:'fake-C'}});
 const wasAborted=signal.aborted;release.resolve();const result=await pending;assert.equal(wasAborted,false);assert.equal(result.value?.ok,true);
});

test('a failed first credential write never reports configured',async t=>{
 const vault=vaultFixture(),api=createAdvisorConnection({vault});t.after(()=>api.close());vault.fail();
 await assert.rejects(api.request({action:'configure',payload:{config,credential:'fake-new'}}),/fixture_write_failed/);
 const status=await api.request({action:'status'});assert.equal(status.configured,false);assert.equal(status.config,null);assert.equal(status.connections.length,0);assert.equal(vault.read(),null);
});

test('a failed new-connection write preserves every existing record and active selection',async t=>{
 const vault=vaultFixture(),api=createAdvisorConnection({vault});t.after(()=>api.close());
 const first=await api.request({action:'configure',payload:{config,credential:'fake-existing'}});const before=vault.read();vault.fail();
 await assert.rejects(api.request({action:'configure',payload:{config:{providerId:'zai',model:'fixture-new'},credential:'fake-new'}}),/fixture_write_failed/);
 assert.deepEqual(vault.read(),before);const status=await api.request({action:'status'});assert.equal(status.activeConnectionId,first.connectionId);assert.equal(status.connections.length,1);
});

test('a failed explicit key replacement preserves in-memory pending results',async t=>{
 const vault=vaultFixture(savedProfile()),api=createAdvisorConnection({vault,tickMs:10000});t.after(()=>api.close());await api.request({action:'status'});const before=vault.read();vault.fail();
 await assert.rejects(api.request({action:'configure',payload:{config:{...config,connectionId:'fixture-A'},credential:'fake-new'}}),/fixture_write_failed/);
 assert.deepEqual(vault.read(),before);assert.equal((await api.request({action:'pollBackground'})).results[0]?.id,'pending-result');
});

test('uninstall aggregates unconfirmed revocation for configured and unconfigured accounts',async t=>{
 const accounts=new Set(['account-A','account-B']),signedOut=[];
 const auth={credential:async()=>({apiKey:'fake-plan'}),select:async()=>({}),status:async()=>({accounts:[...accounts].map(id=>({id}))}),cancel:async()=>{},signOut:async({accountId})=>{accounts.delete(accountId);signedOut.push(accountId);return {remoteRevocationConfirmed:accountId!=='account-A'};},close:async()=>{}};
 const api=createAdvisorConnection({auth});t.after(()=>api.close());
 await api.request({action:'configure',payload:{config:{providerId:'openai',authMode:'chatgpt',accountId:'account-A',model:'fixture-plan'}}});
 const result=await api.request({action:'uninstall'});assert.equal(result.remoteRevocationConfirmed,false);assert.deepEqual(signedOut,['account-A','account-B']);assert.equal(result.credentialsRevoked,true);
});
