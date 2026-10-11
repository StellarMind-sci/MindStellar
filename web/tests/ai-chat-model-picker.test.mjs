import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';

async function mount(t,extra=''){
 const b=await startChrome();t.after(async()=>{try{assert.deepEqual(b.exceptions,[]);}finally{await b.close();}});
 await b.call('Page.setDocumentContent',{frameId:(await b.call('Page.getFrameTree')).frameTree.frame.id,html:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><button id="outside">工作区</button>'});
 await b.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 const result=await build({stdin:{contents:`import {initializeAdvisorWindow} from './ai-advisor-window.mjs';
 window.data={config:{advisorName:'星',provider:'deepseek',connectionId:'ds',model:'shared',voice:{stt:{mode:'browser',consent:false}}},messages:[],proposals:[],usage:{},conversations:[{id:'default',title:'默认对话'},{id:'work',title:'学习对话'}],activeConversationId:'default',window:{x:50,y:50,width:480,height:580}};
 window.calls={catalog:[],select:[],settings:[],send:[],test:0,stop:0};
 window.catalog={groups:[{providerId:'deepseek',name:'DeepSeek',models:[{id:'shared',name:'Shared DS',connectionId:'ds',connectionLabel:'API A'}]},{providerId:'openai',name:'OpenAI',models:[{id:'shared',name:'Shared OpenAI',connectionId:'oa',connectionLabel:'API B'},{id:'shared',name:'Shared OpenAI',connectionId:'plan',connectionLabel:'ChatGPT learner'}]}],activeConnectionId:'ds'};
 const configs={ds:{connectionId:'ds',providerId:'deepseek',region:null,protocol:'openai',baseUrl:'https://api.deepseek.com',model:'shared',authMode:'apiKey',maxTokens:1024},oa:{connectionId:'oa',providerId:'openai',region:null,protocol:'openai',baseUrl:'https://api.openai.com/v1',model:'shared',authMode:'apiKey',maxTokens:1024},plan:{connectionId:'plan',providerId:'openai',region:null,protocol:'openai',baseUrl:'https://api.openai.com/v1',model:'shared',authMode:'chatgpt',accountId:'learner',maxTokens:1024}};
 window.api={getData:()=>data,updateData:async fn=>fn(data),modelCatalog:async input=>{calls.catalog.push(input);return structuredClone(catalog);},selectConnection:async input=>{calls.select.push(input);const config={...configs[input.connectionId],model:input.model};if(!config.providerId)throw new Error('unknown connection');Object.assign(data.config,config,{provider:config.providerId,connection:{connectionId:input.connectionId,configured:true,status:'configured'}});return {configured:true,connectionStatus:'configured',config,activeConnectionId:input.connectionId};},send:async(text,references)=>{calls.send.push({text,references,connectionId:data.config.connectionId,model:data.config.model,authMode:data.config.authMode});},stop:()=>{calls.stop++;},openSettings:tab=>calls.settings.push(tab),testConnection:async()=>{calls.test++;return {ok:true};},selectConversation:async id=>{data.activeConversationId=id;}};
 ${extra}
 window.ui=initializeAdvisorWindow(api);ui.setInstalled(true);ui.open();`,resolveDir:fileURLToPath(new URL('../modules/',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
 await b.run(result.outputFiles[0].text);return b;
}
async function openPicker(b){await b.click('#ai-advisor-model');assert.equal(await b.run('!!document.querySelector("[data-advisor-model-picker]")'),true);await b.waitFor('document.querySelector("[data-advisor-model-picker]").options.length>1');}
async function choose(b,id){const value=await b.run('Array.from(document.querySelector("[data-advisor-model-picker]").options).find(o=>o.dataset.connectionId==='+JSON.stringify(id)+').value');await b.fill('[data-advisor-model-picker]',value);await b.waitFor('document.querySelector("#ai-advisor-window").getAttribute("aria-busy")==="false"');}

test('composer grouped selection invokes the exact saved connection even when model IDs match',{timeout:60000},async t=>{
 const b=await mount(t);await b.fill('#ai-advisor-input','保留并发送这条草稿');await openPicker(b);
 assert.deepEqual(await b.run('Array.from(document.querySelectorAll("[data-advisor-model-picker] optgroup")).map(g=>g.label)'),['DeepSeek','OpenAI']);
 assert.deepEqual(await b.run('Array.from(document.querySelectorAll("[data-advisor-model-picker] optgroup[label=OpenAI] option")).map(o=>o.textContent)'),['Shared OpenAI · API B','Shared OpenAI · ChatGPT learner']);
 await choose(b,'plan');
 assert.deepEqual(await b.run('calls.select'),[{connectionId:'plan',model:'shared'}]);
 assert.equal(await b.run('document.querySelector("#ai-advisor-input").value'),'保留并发送这条草稿');assert.equal(await b.run('document.querySelector("#ai-advisor-window").hidden'),false);
 assert.equal(await b.run('document.querySelector(".ai-advisor-popover").hidden'),true);
 await b.click('#ai-advisor-send');await b.waitFor('calls.send.length===1');
 assert.deepEqual(await b.run('calls.send[0]'),{text:'保留并发送这条草稿',references:[],connectionId:'plan',model:'shared',authMode:'chatgpt'});
 assert.deepEqual(await b.run('calls.catalog'),[{refresh:false}]);assert.equal(await b.run('calls.test'),0);assert.deepEqual(await b.run('calls.settings'),[]);
});

test('empty cache offers connection management without invented models or network refresh',{timeout:60000},async t=>{
 const b=await mount(t,'catalog.groups=[];');await b.click('#ai-advisor-model');
 assert.equal(await b.run('!!document.querySelector("[data-advisor-model-picker]")'),true);
 await b.waitFor('document.querySelector("[data-advisor-model-picker-status]").textContent.includes("缓存")');
 assert.equal(await b.run('document.querySelector("[data-advisor-model-picker]").disabled'),true);
 assert.equal(await b.run('document.querySelectorAll("[data-advisor-model-picker] optgroup").length'),0);
 await b.click('[data-advisor-manage-connections]');assert.deepEqual(await b.run('calls.settings'),['connection']);assert.equal(await b.run('document.querySelector("#ai-advisor-window").hidden'),true);
 assert.deepEqual(await b.run('calls.catalog'),[{refresh:false}]);assert.equal(await b.run('calls.test'),0);
});

test('catalog failures keep cached choices and expose only finite safe diagnostics',{timeout:60000},async t=>{
 const b=await mount(t);await openPicker(b);await b.click('#outside');await b.run('document.querySelector("#outside").dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))');
 await b.run('api.modelCatalog=async()=>{throw Object.assign(new Error("raw-private-key <img src=x>"),{code:"provider_unreachable"})};');await b.click('#ai-advisor-model');
 assert.equal(await b.run('!!document.querySelector("[data-advisor-model-picker]")'),true);
 await b.waitFor('document.querySelector("[data-advisor-model-picker-status]").textContent.includes("无法连接")');
 assert.equal(await b.run('document.querySelector(".ai-advisor-popover").textContent.includes("raw-private-key")'),false);
 assert.equal(await b.run('document.querySelectorAll("[data-advisor-model-picker] optgroup").length'),2);
 await choose(b,'oa');assert.equal(await b.run('data.config.connectionId'),'oa');
});

test('pending send cannot be interrupted by a model switch, and queued drafts remain',{timeout:60000},async t=>{
 const b=await mount(t,'api.send=()=>new Promise(resolve=>window.finishSend=resolve);');
 await b.fill('#ai-advisor-input','当前请求');await b.click('#ai-advisor-send');await b.waitFor('typeof finishSend==="function"');
 await b.run('ui.submit({text:"待发送草稿"})');await b.click('#ai-advisor-model');
 assert.equal(await b.run('calls.catalog.length'),0);assert.equal(await b.run('calls.select.length'),0);
 await b.click('#ai-advisor-stop');await b.run('finishSend();new Promise(resolve=>setTimeout(resolve,0))');await openPicker(b);await choose(b,'oa');
 assert.match(await b.run('document.querySelector("#ai-advisor-pending-drafts").textContent'),/待发送草稿/);
 assert.equal(await b.run('document.querySelector("#ai-advisor-input").value'),'当前请求');
});

test('late catalog cannot replace another popover or reopen a closed chat',{timeout:60000},async t=>{
 const b=await mount(t,'api.modelCatalog=()=>new Promise(resolve=>window.finishCatalog=resolve);');
 await b.click('#ai-advisor-model');assert.equal(await b.run('typeof finishCatalog'),'function');await b.click('#ai-advisor-mode');
 await b.run('finishCatalog(catalog);new Promise(resolve=>setTimeout(resolve,0))');
 assert.match(await b.run('document.querySelector(".ai-advisor-popover").textContent'),/本次功能/);assert.equal(await b.run('!!document.querySelector("[data-advisor-model-picker]")'),false);
 await b.click('#ai-advisor-model');await b.run('document.querySelector("#ai-advisor-window").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));document.querySelector("#ai-advisor-window").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));finishCatalog(catalog);new Promise(resolve=>setTimeout(resolve,0))');
 assert.equal(await b.run('document.querySelector("#ai-advisor-window").hidden'),true);assert.equal(await b.run('document.querySelector(".ai-advisor-popover").hidden'),true);
});

test('selection errors leave draft, voice mode and previous active connection intact',{timeout:60000},async t=>{
 const b=await mount(t,'api.selectConnection=async()=>{throw Object.assign(new Error("secret-selection-payload"),{code:"provider_credentials_rejected"})};');
 await b.fill('#ai-advisor-input','保留的内容');await b.fill('#ai-advisor-voice-mode','browser');await openPicker(b);await choose(b,'oa');
 assert.equal(await b.run('data.config.connectionId'),'ds');assert.equal(await b.run('document.querySelector("#ai-advisor-input").value'),'保留的内容');assert.equal(await b.run('document.querySelector("#ai-advisor-voice-mode").value'),'browser');
 assert.match(await b.run('document.querySelector("#ai-advisor-status").textContent'),/凭据无效/);assert.equal(await b.run('document.querySelector("#ai-advisor-window").textContent.includes("secret-selection-payload")'),false);
});
