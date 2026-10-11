import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';

async function settingsBrowser(t){
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Page.setDocumentContent',{frameId:(await b.call('Page.getFrameTree')).frameTree.frame.id,html:'<html><body><div id="host"></div></body></html>'});
 const result=await build({stdin:{contents:`import {initializeAdvisorSettings} from './ai-advisor-settings.mjs';
 window.data={config:{advisorName:'星',systemPrompt:'学习助手',style:'supportive',customStyles:[],provider:'deepseek',model:'deepseek-chat',permissions:{health:true},autonomy:{intervalMinutes:60},voice:{rate:1,pitch:1,stt:{mode:'off'}}},jobs:[]};
 window.calls=[];
 const save=(kind,payload)=>new Promise((resolve,reject)=>{window.calls.push({kind,payload});window.pending={kind,payload,resolve:()=>{Object.assign(data.config,payload);resolve();},reject:()=>reject(new Error('fixture save failed'))};});
 const api={getData:()=>data,updateConfig:payload=>save('config',payload),configure:c=>save('connection',{provider:c.providerId,model:c.model}),configureStt:voice=>save('voice',{voice}),getTools:()=>[]};
 window.settings=initializeAdvisorSettings(api);settings.render(document.querySelector('#host'));window.confirm=()=>false;
 `,resolveDir:fileURLToPath(new URL('../modules/',import.meta.url))},bundle:true,write:false,format:'iife',platform:'browser'});
 await b.run(result.outputFiles[0].text);return b;
}
const idle=b=>b.waitFor('!document.querySelector("[data-as-action=apply]").disabled');

for(const [action,field,first,second]of [
 ['configure','model','model-a','model-b'],
 ['save-persona','advisorName','名称 A','名称 B'],
 ['save-voice','voiceRate','1.2','1.5'],
 ['save-autonomy','autonomyInterval','30','45'],
 ['save-permissions','permission-health',false,true],
])test(action+' only acknowledges the submitted snapshot, never edits made while awaiting',async t=>{
 const b=await settingsBrowser(t);
 const edit=async v=>typeof v==='boolean'?b.run(`document.querySelector('[name="${field}"]').checked=${v};document.querySelector('[name="${field}"]').dispatchEvent(new Event('change',{bubbles:true}))`):b.fill('[name="'+field+'"]',v);
 await edit(first);await b.click('[data-as-action="'+action+'"]');await b.waitFor('!!window.pending');
 // Programmatic edits also exercise the snapshot even when user controls are locked.
 await edit(second);await b.run('pending.resolve()');await idle(b);
 assert.equal(await b.run('settings.hasUnsavedChanges()'),true);
 assert.equal(await b.run('settings.confirmLeave()'),false);
 await edit(first);assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
 assert.deepEqual(b.exceptions,[]);
});

test('persona retains a newer off-screen style draft after the submitted style saves',async t=>{
 const b=await settingsBrowser(t);
 await b.fill('[name=stylePrompt]','submitted supportive');await b.fill('[name=style]','coach');
 await b.click('[data-as-action=save-persona]');await b.waitFor('!!window.pending');
 await b.fill('[name=style]','supportive');await b.fill('[name=stylePrompt]','new supportive draft');await b.fill('[name=style]','coach');
 await b.run('pending.resolve()');await idle(b);
 assert.equal(await b.run('data.config.stylePromptOverrides.supportive'),'submitted supportive');
 assert.equal(await b.run('settings.hasUnsavedChanges()'),true);
 await b.fill('[name=style]','supportive');assert.equal(await b.run('document.querySelector("[name=stylePrompt]").value'),'new supportive draft');
});

test('pending saves lock controls and providers and restore previously disabled controls',async t=>{
 const b=await settingsBrowser(t);
 await b.run('document.querySelector("[name=sttCredential]").disabled=true;document.querySelector("[data-as-action=models]").disabled=true');
 await b.fill('[name=model]','model-a');await b.click('[data-as-action=configure]');await b.waitFor('!!window.pending');
 assert.equal(await b.run('document.querySelector("[name=model]").disabled'),true);
 assert.equal(await b.run('document.querySelector("[data-as-provider=openai]").disabled'),true);
 await b.click('[data-as-provider=openai]');assert.equal(await b.run('document.querySelector("[name=provider]").value'),'deepseek');
 await b.run('pending.resolve()');await idle(b);
 assert.equal(await b.run('document.querySelector("[name=model]").disabled'),false);
 assert.equal(await b.run('document.querySelector("[name=sttCredential]").disabled'),true);
 assert.equal(await b.run('document.querySelector("[data-as-action=models]").disabled'),true);
});

test('failed connection retains editable non-secret drafts but clears its submitted credential',async t=>{
 const b=await settingsBrowser(t);
 await b.fill('[name=model]','model-a');await b.fill('[name=credential]','fixture-only');await b.click('[data-as-action=configure]');
 assert.equal(await b.run('document.querySelector("[name=credential]").value'),'');await b.run('pending.reject()');await idle(b);
 assert.equal(await b.run('document.querySelector("[name=credential]").value'),'');
 assert.equal(await b.run('settings.hasUnsavedChanges()'),true);
});

test('partial apply acknowledges only submitted successful panels and retains navigation drafts',async t=>{
 const b=await settingsBrowser(t);
 await b.fill('[name=model]','model-a');
 await b.fill('[name=advisorName]','unsaved persona');await b.fill('[name=voiceRate]','1.2');await b.click('[data-as-action=apply]');
 await b.fill('[name=model]','model-b');
 await b.run('pending.resolve()');await b.waitFor('pending.kind==="voice"');
 await b.run('pending.reject()');await idle(b);
 assert.match(await b.run('document.querySelector("[data-as-status]").textContent'),/部分设置已应用/);
 assert.equal(await b.run('data.config.model'),'model-a');assert.equal(await b.run('data.config.advisorName'),'星');
 assert.equal(await b.run('settings.confirmLeave()'),false);
 await b.click('[data-as-tab=persona]');await b.click('[data-as-tab=connection]');
 assert.equal(await b.run('document.querySelector("[name=model]").value'),'model-b');
 assert.equal(await b.run('document.querySelector("[name=advisorName]").value'),'unsaved persona');
 await b.fill('[name=voiceRate]','1');await b.fill('[name=advisorName]','星');
 assert.equal(await b.run('settings.hasUnsavedChanges()'),true);
 await b.fill('[name=model]','model-a');
 assert.equal(await b.run('settings.hasUnsavedChanges()'),false);
});
