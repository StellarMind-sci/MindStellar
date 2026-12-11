import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorConnection} from '../modules/ai-advisor-connection.mjs';

const legacyCredential = crypto.randomUUID();
const planCredential = crypto.randomUUID();
const alternateCredential = crypto.randomUUID();
const providerCredential = crypto.randomUUID();
const deepseek={providerId:'deepseek',model:'ds-fixture'},glm={providerId:'zai',region:'cn',model:'glm-fixture'};
function fixture(){
 let saved=null;const requests=[];
 const vault={load:async()=>structuredClone(saved),save:async value=>{saved=structuredClone(value);},clear:async()=>{saved=null;}};
 const fetch=async(url,init)=>{requests.push({url,authorization:init.headers.Authorization,body:init.body});return Response.json(url.endsWith('/models')?{data:[{id:url.includes('deepseek')?'ds-fixture':'glm-fixture'}]}:{choices:[{message:{content:'OK'}}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}});};
 return {vault,fetch,requests};
}
async function saveTwo(api){return {first:await api.request({action:'configure',payload:{config:deepseek,credential:providerCredential}}),second:await api.request({action:'configure',payload:{config:glm,credential:alternateCredential}})};}
test('saving another provider preserves both independently addressable connections',async()=>{
 const f=fixture(),api=createAdvisorConnection({...f,persistent:true});try{const {first,second}=await saveTwo(api),state=await api.request({action:'status'});assert.ok(Array.isArray(state.connections),'status must expose saved connections');assert.equal(state.connections.length,2);assert.notEqual(first.connectionId,second.connectionId);assert.equal((await api.request({action:'testConnection',payload:{config:deepseek}})).ok,true);assert.equal(f.requests.at(-1).authorization,'Bearer ' + providerCredential);}finally{await api.close();}
});
test('selecting a saved model changes routing without replacing any credential',async()=>{
 const f=fixture(),api=createAdvisorConnection({...f,persistent:true});try{const {first}=await saveTwo(api);await api.request({action:'selectConnection',payload:{connectionId:first.connectionId,model:'ds-fixture'}});await api.request({action:'chat',payload:{messages:[{role:'user',content:'Hi'}]}});assert.equal(f.requests.at(-1).authorization,'Bearer ' + providerCredential);assert.equal(JSON.parse(f.requests.at(-1).body).model,'ds-fixture');assert.equal((await api.request({action:'connections'})).connections.length,2);}finally{await api.close();}
});
test('restarting the registry retains saved keys and the chosen connection',async()=>{
 const f=fixture();let api=createAdvisorConnection({...f,persistent:true});try{const {first}=await saveTwo(api);await api.request({action:'selectConnection',payload:{connectionId:first.connectionId,model:'ds-fixture'}});await api.close();api=createAdvisorConnection({...f,persistent:true});const state=await api.request({action:'status'});assert.equal(state.activeConnectionId,first.connectionId);assert.equal(state.connections.length,2);assert.equal(state.connected,false);await api.request({action:'testConnection'});assert.equal(f.requests.at(-1).authorization,'Bearer ' + providerCredential);}finally{await api.close();}
});
test('an empty key when editing a saved connection reuses its key',async()=>{
 const f=fixture(),api=createAdvisorConnection({...f,persistent:true});try{const {first}=await saveTwo(api);await api.request({action:'configure',payload:{config:{...deepseek,connectionId:first.connectionId,model:'ds-fixture-2'},credential:''}});await api.request({action:'testConnection'});assert.equal(f.requests.at(-1).authorization,'Bearer ' + providerCredential);assert.equal((await api.request({action:'status'})).connections.length,2);}finally{await api.close();}
});
test('the grouped catalog associates discovered models with their saved credential',async()=>{
 const f=fixture(),api=createAdvisorConnection({...f,persistent:true});try{const {first,second}=await saveTwo(api);await api.request({action:'listModels',payload:{config:deepseek}});await api.request({action:'listModels',payload:{config:glm}});const catalog=await api.request({action:'modelCatalog'});assert.deepEqual(catalog.groups.map(g=>[g.providerId,g.models[0].id,g.models[0].connectionId]),[['deepseek','ds-fixture',first.connectionId],['zai','glm-fixture',second.connectionId]]);assert.ok(!JSON.stringify(catalog).includes(providerCredential));assert.ok(!JSON.stringify(catalog).includes(alternateCredential));}finally{await api.close();}
});
test('disconnecting one saved connection does not remove the others',async()=>{
 const f=fixture(),api=createAdvisorConnection({...f,persistent:true});try{await saveTwo(api);await api.request({action:'disconnect',payload:{config:glm}});const state=await api.request({action:'status'});assert.equal(state.connections.length,1);assert.equal(state.config.providerId,'deepseek');await api.request({action:'testConnection'});assert.equal(f.requests.at(-1).authorization,'Bearer ' + providerCredential);}finally{await api.close();}
});
test('legacy single-connection secure records are migrated without losing their key',async()=>{
 const f=fixture();await f.vault.save({config:{...deepseek,protocol:'openai',region:null,baseUrl:'https://api.deepseek.com',authMode:'apiKey',maxTokens:1024},credential:{apiKey:legacyCredential}});const api=createAdvisorConnection({...f,persistent:true});try{assert.equal((await api.request({action:'status'})).connections.length,1);await api.request({action:'testConnection'});assert.equal(f.requests.at(-1).authorization,'Bearer ' + legacyCredential);}finally{await api.close();}
});
test('subscription account selection and sign-out never erase unrelated API connections',async()=>{
 const f=fixture(),accounts=new Set(['acct1']),auth={select:async({accountId})=>({activeAccountId:accountId}),credential:async id=>{assert.ok(accounts.has(id));return {accessToken:planCredential};},status:async()=>({accounts:[...accounts].map(id=>({id,signedIn:true}))}),signOut:async({accountId})=>{accounts.delete(accountId);return {remoteRevocationConfirmed:true};},close:async()=>{}};const api=createAdvisorConnection({...f,auth,persistent:true});try{await api.request({action:'configure',payload:{config:deepseek,credential:providerCredential}});await api.request({action:'configure',payload:{config:{providerId:'openai',authMode:'chatgpt',accountId:'acct1',model:'plan-fixture'}}});await api.request({action:'authSelect',payload:{accountId:'acct1'}});await api.request({action:'authSignOut',payload:{accountId:'acct1'}});const state=await api.request({action:'status'});assert.equal(state.connections.length,1);assert.equal(state.config.providerId,'deepseek');await api.request({action:'testConnection'});assert.equal(f.requests.at(-1).authorization,'Bearer ' + providerCredential);}finally{await api.close();}
});
test('frozen shared authorization adapters remain usable across connections',async()=>{
 const auth=Object.freeze({status:async()=>({accounts:[]}),close:async()=>{}});
 const api=createAdvisorConnection({...fixture(),auth});try{assert.equal((await api.request({action:'authStatus'})).accounts.length,0);}finally{await api.close();}
});
