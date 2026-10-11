import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';

async function mount(t,extra=''){
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Page.setDocumentContent',{frameId:(await b.call('Page.getFrameTree')).frameTree.frame.id,html:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="host"></div>'});
 const result=await build({stdin:{contents:`import {initializeAdvisorSettings} from './ai-advisor-settings.mjs';
 window.records=['ds','oa','sub'].map((id,i)=>({connectionId:id,config:{connectionId:id,providerId:i?'openai':'deepseek',region:null,baseUrl:i?'https://api.openai.com/v1':'https://api.deepseek.com',protocol:'openai',authMode:i===2?'chatgpt':'apiKey',...(i===2?{accountId:'learner'}:{}),model:i===2?'plan-model':'shared',maxTokens:1024},models:[{id:i===2?'plan-model':'shared',name:i===2?'Plan model':i?'OpenAI shared':'DeepSeek shared'}],credentialStored:true,connectionStatus:'configured',connected:false,error:null}));
 window.active='ds';window.calls=[];window.confirm=()=>true;
 window.data={config:{advisorName:'星',systemPrompt:'帮助学习',style:'supportive',customStyles:[],provider:'deepseek',model:'shared',connectionId:'ds',connection:{connectionId:'ds',configured:true,status:'configured'},permissions:{},capabilities:[],autonomy:{timeWindow:{},budget:{}},voice:{rate:1,pitch:1,stt:{mode:'off'}}},jobs:[]};
 const activate=c=>Object.assign(data.config,{...c,provider:c.providerId,connection:{connectionId:c.connectionId,configured:true,status:'configured'}});
 const registry=()=>({connections:structuredClone(records),activeConnectionId:active});window.activate=activate;window.registry=registry;
 window.catalog=()=>({groups:[{providerId:'deepseek',name:'DeepSeek',models:[{id:'shared',name:'DeepSeek shared',connectionId:'ds',connectionLabel:'API ds'}]},{providerId:'openai',name:'OpenAI',models:[{id:'shared',name:'OpenAI shared',connectionId:'oa',connectionLabel:'API oa'},{id:'plan-model',name:'Plan model',connectionId:'sub',connectionLabel:'ChatGPT learner'}]}],activeConnectionId:active});
 window.api={getData:()=>data,getTools:()=>[],updateConfig:async p=>Object.assign(data.config,p),connections:async()=>registry(),status:async()=>({...registry(),runtime:'web',runtimeAvailable:true,supportsSubscription:true,connectionStatus:'configured',config:records.find(c=>c.connectionId===active)?.config,webEntryUrl:'http://127.0.0.1:8765/'}),modelCatalog:async input=>{calls.push({kind:'catalog',input});return catalog();},configure:async(c,key)=>{calls.push({kind:'configure',config:c,key});const id=c.connectionId||'new',record=records.find(r=>r.connectionId===id),next={...(record||records[0]),connectionId:id,config:{...c,connectionId:id},credentialStored:Boolean(key)||!!record?.credentialStored};if(record)Object.assign(record,next);else records.push(next);active=id;activate(next.config);return {configured:true,config:next.config,connectionId:id,credentialStored:next.credentialStored};},selectConnection:async input=>{calls.push({kind:'select',input});const record=records.find(r=>r.connectionId===input.connectionId);active=input.connectionId;const c={...record.config,model:input.model||record.config.model};activate(c);return {configured:true,connected:false,connectionStatus:'configured',config:c,activeConnectionId:active};},disconnect:async c=>{calls.push({kind:'disconnect',config:c});records=records.filter(r=>r.connectionId!==c.connectionId);return registry();},listModels:async c=>({models:records.find(r=>r.connectionId===c.connectionId)?.models||[]}),testConnection:async c=>{calls.push({kind:'test',config:c});return {ok:true};},authBegin:async()=>{calls.push({kind:'authBegin'});return {status:'pending'};},authCancel:async()=>({status:'cancelled'}),usage:async()=>({status:'unsupported'})};
 ${extra}
 window.settings=initializeAdvisorSettings(api);settings.render(document.querySelector('#host'));settings.selectTab('connection');`,resolveDir:fileURLToPath(new URL('../modules/',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
 await b.run(result.outputFiles[0].text);await b.run('new Promise(resolve=>setTimeout(resolve,50))');return b;
}
const idle=b=>b.waitFor('!document.querySelector("[data-as-action=apply]").disabled');

test('saved connections edit exact ID, reuse blank credentials and never auto test API saves',async t=>{
 const b=await mount(t);
 assert.equal(await b.run('document.querySelectorAll("[data-as-saved-connections] option").length'),4);
 await b.fill('[data-as-saved-connections]','oa');
 assert.equal(await b.run('document.querySelector("[name=credential]").value'),'');
 assert.match(await b.run('document.querySelector("[name=credential]").placeholder'),/已保存/);
 await b.fill('[name=model]','edited');await b.click('[data-as-action=configure]');await idle(b);
 assert.deepEqual(await b.run('({id:calls.find(c=>c.kind==="configure").config.connectionId,key:calls.find(c=>c.kind==="configure").key??null,other:records.find(r=>r.connectionId==="ds").credentialStored,tests:calls.filter(c=>c.kind==="test").length})'),{id:'oa',key:null,other:true,tests:0});
 assert.equal(await b.run('data.config.connectionId'),'oa');assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});

test('grouped chooser selects duplicate model IDs with exact connection and preserves persona drafts',async t=>{
 const b=await mount(t);await b.fill('[name=advisorName]','未应用个性');
 assert.deepEqual(await b.run('Array.from(document.querySelectorAll("[data-as-model-chooser] optgroup")).map(g=>g.label)'),['DeepSeek','OpenAI']);
 const option=await b.run('Array.from(document.querySelector("[data-as-model-chooser]").options).find(o=>o.dataset.connectionId==="oa").value');
 await b.fill('[data-as-model-chooser]',option);await idle(b);
 assert.deepEqual(await b.run('({id:data.config.connectionId,nested:data.config.connection.connectionId,model:data.config.model,selected:calls.find(c=>c.kind==="select").input})'),{id:'oa',nested:'oa',model:'shared',selected:{connectionId:'oa',model:'shared'}});
 assert.equal(await b.run('document.querySelector("[name=advisorName]").value'),'未应用个性');assert.equal(await b.run('settings.hasUnsavedChanges()'),true);
 assert.equal(await b.run('calls.some(c=>c.kind==="catalog"&&c.input?.refresh===true)'),false);
});

test('explicit catalog refresh labels cache and manual fallback on failure without leaking payload',async t=>{
 const b=await mount(t);await b.run('api.modelCatalog=async input=>{calls.push({kind:"catalog",input});throw Object.assign(new Error("raw-private-key"),{code:"provider_unreachable"});}');
 assert.equal(await b.run('!!document.querySelector("[data-as-action=refresh-catalog]")'),true);
 await b.click('[data-as-action=refresh-catalog]');await idle(b);
 assert.equal(await b.run('calls.filter(c=>c.kind==="catalog"&&c.input?.refresh===true).length'),1);
 assert.match(await b.run('document.querySelector("[data-as-catalog-status]").textContent'),/缓存.*手动/);
 assert.equal(await b.run('document.querySelector("#host").textContent.includes("raw-private-key")'),false);
 assert.equal(await b.run('document.querySelectorAll("[data-as-model-chooser] optgroup").length'),2);
});

test('targeted disconnect preserves other records and new connection omits previous ID',async t=>{
 const b=await mount(t);assert.equal(await b.run('!!document.querySelector("[data-as-saved-connections]")'),true);await b.fill('[data-as-saved-connections]','oa');await b.click('[data-as-action=disconnect]');await idle(b);
 assert.deepEqual(await b.run('records.map(r=>r.connectionId)'),['ds','sub']);assert.equal(await b.run('calls.find(c=>c.kind==="disconnect").config.connectionId'),'oa');
 await b.click('[data-as-action=new-connection]');await b.fill('[name=model]','manual-model');await b.fill('[name=credential]','fixture-key');await b.click('[data-as-action=configure]');await idle(b);
 assert.equal(await b.run('calls.find(c=>c.kind==="configure").config.connectionId??null'),null);assert.equal(await b.run('document.querySelector("[name=credential]").value'),'');
});

test('supported backend enables subscription and precise conditional browser link',async t=>{
 const b=await mount(t);await b.click('[data-as-provider=openai]');assert.equal(await b.run('document.querySelector("option[value=chatgpt]").disabled'),false);
 assert.deepEqual(await b.run('(()=>{const a=document.querySelector("[data-as-web-entry]");return {url:a?.href,target:a?.target,rel:a?.rel}})()'),{url:'http://127.0.0.1:8765/',target:'_blank',rel:'noopener'});
 assert.doesNotMatch(await b.run('document.querySelector("[data-as-subscription]").textContent'),/Android 暂用|纯网页.*暂用/);
 await b.fill('[name=authMode]','chatgpt');await b.click('[data-as-action=auth-begin]');await idle(b);await b.click('[data-as-action=auth-cancel]');await idle(b);assert.equal(await b.run('calls.filter(c=>c.kind==="authBegin").length'),1);
});

test('stale catalog response cannot replace newer connection state after save',async t=>{
 const b=await mount(t,'api.modelCatalog=()=>new Promise(resolve=>window.finishCatalog=resolve);');
 assert.equal(await b.run('typeof window.finishCatalog'),'function');
 await b.run('window.oldCatalog=finishCatalog;api.modelCatalog=async()=>catalog();');
 await b.fill('[name=model]','latest');await b.click('[data-as-action=configure]');await b.waitFor('data.config.model==="latest"');
 await b.run('oldCatalog({groups:[{providerId:"openai",name:"stale",models:[{id:"old",name:"old",connectionId:"gone",connectionLabel:"gone"}]}]});');await idle(b);
 assert.equal(await b.run('data.config.connectionId'),'ds');assert.equal(await b.run('document.querySelector("[name=model]").value'),'latest');
 assert.equal(await b.run('document.querySelector("[data-as-model-chooser]").textContent.includes("stale")'),false);
});

for(const [field,next]of [['provider','openai'],['authMode','local'],['baseUrl','http://127.0.0.1:9999/v1']])test('changing '+field+' identity omits loaded connection ID',async t=>{
 const b=await mount(t,`records[0].config.providerId='custom-openai';records[0].config.baseUrl='http://127.0.0.1:8000/v1';data.config.provider='custom-openai';data.config.baseUrl='http://127.0.0.1:8000/v1';`);
 assert.equal(await b.run('!!document.querySelector("[data-as-saved-connections]")'),true);
 await b.fill('[name='+field+']',next);await b.click('[data-as-action=configure]');await idle(b);
 assert.equal(await b.run('calls.find(c=>c.kind==="configure").config.connectionId??null'),null);
 assert.equal(await b.run('records.find(r=>r.connectionId==="ds").config.baseUrl'),'http://127.0.0.1:8000/v1');
});

test('fresh status adoption hydrates active backend fields without making a draft',async t=>{
 const b=await mount(t,`api.status=async()=>{const record=records[2];active='sub';activate(record.config);return {...registry(),config:record.config,runtime:'web',runtimeAvailable:true,supportsSubscription:true,connectionStatus:'configured'};};`);
 assert.deepEqual(await b.run('({provider:document.querySelector("[name=provider]").value,mode:document.querySelector("[name=authMode]").value,id:document.querySelector("[name=connectionId]").value,model:document.querySelector("[name=model]").value,account:document.querySelector("[name=accountId]").value,dirty:settings.hasUnsavedChanges()})'),{provider:'openai',mode:'chatgpt',id:'sub',model:'plan-model',account:'learner',dirty:false});
 assert.equal(await b.run('document.querySelector("[data-as-web-entry]").hidden'),true);
});

test('status adoption does not replace connection fields edited while status is awaiting',async t=>{
 const b=await mount(t,'api.status=()=>new Promise(resolve=>window.finishStatus=resolve);');
 await b.fill('[name=model]','my-unsaved-model');await b.run('active="oa";activate(records[1].config);finishStatus({...registry(),config:records[1].config,runtime:"web",runtimeAvailable:true,supportsSubscription:true});new Promise(resolve=>setTimeout(resolve,0))');
 assert.equal(await b.run('document.querySelector("[name=model]").value'),'my-unsaved-model');assert.equal(await b.run('settings.hasUnsavedChanges()'),true);
});

test('saved subscription stays selected while runtime capability is still pending',async t=>{
 const b=await mount(t,'activate(records[2].config);active="sub";api.status=()=>new Promise(resolve=>window.finishStatus=resolve);');
 assert.equal(await b.run('document.querySelector("[name=authMode]").value'),'chatgpt');
 await b.run('finishStatus({...registry(),config:records[2].config,runtime:"web",runtimeAvailable:true,supportsSubscription:true});new Promise(resolve=>setTimeout(resolve,0))');
 assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});

test('stale per-connection discovery cannot insert models after a newer form identity is chosen',async t=>{
 const b=await mount(t,'api.listModels=()=>new Promise(resolve=>window.finishModels=resolve);');
 await b.click('[data-as-action=models]');await b.waitFor('typeof finishModels==="function"');
 await b.fill('[name=provider]','openai');await b.run('finishModels({models:[{id:"old-ds-model",name:"Old DS model"}]})');await idle(b);
 assert.equal(await b.run('Array.from(document.querySelector("#advisor-model-list").options).some(o=>o.value==="old-ds-model")'),false);
});

test('cancelled draft discard never changes the active grouped model connection',async t=>{
 const b=await mount(t);await b.fill('[name=model]','unsaved');await b.run('window.confirm=()=>false');
 const option=await b.run('Array.from(document.querySelector("[data-as-model-chooser]").options).find(o=>o.dataset.connectionId==="oa").value');await b.fill('[data-as-model-chooser]',option);
 assert.equal(await b.run('calls.filter(c=>c.kind==="select").length'),0);assert.equal(await b.run('document.querySelector("[name=model]").value'),'unsaved');
});

test('empty cached catalog becomes an enabled chooser after explicit discovery',async t=>{
 const b=await mount(t,'api.modelCatalog=async input=>input?.refresh?catalog():{groups:[],activeConnectionId:active};');
 assert.equal(await b.run('document.querySelector("[data-as-model-chooser]").disabled'),true);
 await b.click('[data-as-action=refresh-catalog]');await idle(b);
 assert.equal(await b.run('document.querySelector("[data-as-model-chooser]").disabled'),false);
});

test('editing a saved inactive connection restores its baseline and status',async t=>{
 const b=await mount(t);
 await b.fill('[data-as-saved-connections]','oa');
 await b.click('[data-as-action=test]');await idle(b);
 assert.equal(await b.run('calls.filter(c=>c.kind==="test").length'),1);
 assert.equal(await b.run('calls.find(c=>c.kind==="test")?.config.connectionId'),'oa');
});
test('reading a directory offers real API IDs without silently changing saved model',async t=>{
 const b=await mount(t,'records[0].config.model="DeepSeek-v4.1-flash";records[0].models=[{id:"deepseek-flash",name:"DeepSeek-V4.1-Flash"}];activate(records[0].config);');
 await b.click('[data-as-action=models]');await idle(b);
 assert.equal(await b.run('document.querySelector("[data-as-discovered-models] option[value=\\"deepseek-flash\\"]")?.textContent'),'DeepSeek-V4.1-Flash · deepseek-flash');
 await b.fill('[data-as-discovered-models]','deepseek-flash');
 assert.equal(await b.run('document.querySelector("[name=model]").value'),'deepseek-flash');
 assert.equal(await b.run('calls.filter(c=>c.kind==="configure").length'),0);
});
