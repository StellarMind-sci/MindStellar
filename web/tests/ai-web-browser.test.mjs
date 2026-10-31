import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';

test('formal HTML uses independent same-origin service, saves privately and restores after reload',{timeout:60000},async t=>{
 let saved=null,fail=false;const calls=[];
 const provider={listModels:async()=>({status:'available',models:[{id:'fixture-model',name:'Fixture model'}]}),
  testConnection:async(config,credential)=>{calls.push({config,credential});if(fail)throw Object.assign(new Error('must never expose fixture-key'),{code:'provider_quota_exhausted'});return {ok:true};},
  chat:async()=>({text:'OK',toolCalls:[],usage:null}),usage:async()=>({status:'unsupported',entries:[]}),transcribe:async()=>({text:''})};
 const auth={status:async()=>({status:'disconnected',accounts:[],activeAccountId:null}),close:async()=>{}};
 const server=await startWebServer({port:0,provider,auth,vault:{load:async()=>structuredClone(saved),save:async value=>{saved=structuredClone(value);},clear:async()=>{saved=null;}}});
 t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.advisor');
 await b.run('window.MindStellarExperience.advisor.setPluginStatus("ai-advisor","installed")');
 await b.run('openSettings();selectSettingsSection("advisor")');
 await b.click('[data-as-tab=connection]');
 await b.fill('[name=provider]','openai');
 await b.waitFor('document.querySelector("[name=authMode] option[value=chatgpt]")?.disabled===false');
 await b.fill('[name=provider]','deepseek');await b.fill('[name=model]','fixture-model');await b.fill('[name=credential]','fixture-key');
 await b.click('[data-as-action=configure]');
 await b.waitFor('window.MindStellarExperience.advisor.getData().config.connection.configured===true&&!document.querySelector("[data-as-action=test]").disabled');
 assert.equal(await b.run('document.querySelector("[name=credential]").value'),'');
 assert.ok(saved.records.some(row=>row.record.credential.apiKey==='fixture-key'));
 assert.equal(await b.run('JSON.stringify(localStorage).includes("fixture-key")'),false);
 assert.equal(await b.run('JSON.stringify(sessionStorage).includes("fixture-key")'),false);
 await b.click('[data-as-action=test]');
 await b.waitFor('document.querySelector("[data-as-connection-status]").dataset.state==="verified"');
 assert.equal(calls[0].credential.apiKey,'fixture-key');assert.equal(calls[0].config.maxTokens,null);
 fail=true;await b.click('[data-as-action=test]');
 await b.waitFor('document.querySelector("[data-as-connection-status]").dataset.state==="failed"');
 assert.match(await b.run('document.querySelector("[data-as-status]").textContent'),/额度|余额/);
 assert.equal(await b.run('document.body.innerText.includes("fixture-key")'),false);
 await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__mindstellarReloadProbe=true;'});await b.call('Page.reload');await b.waitFor('window.__mindstellarReloadProbe===true&&document.readyState==="complete"&&typeof openSettings==="function"&&!!window.MindStellarExperience?.advisor');
 await b.run('openSettings();selectSettingsSection("advisor")');await b.click('[data-as-tab=connection]');
 await b.waitFor('document.querySelector("[name=model]").value==="fixture-model"');
 assert.equal(await b.run('document.querySelector("[name=maxTokens]").value'),'');
 assert.equal(await b.run('document.querySelector("[name=credential]").value'),'');
 await b.fill('[name=provider]','openai');
 await b.waitFor('!document.querySelector("[name=authMode] option[value=chatgpt]").disabled');
 await b.fill('[name=authMode]','chatgpt');
 assert.equal(await b.run('document.querySelector("[data-as-auth]").hidden'),false);
 assert.equal(await b.run('document.querySelector("[data-as-subscription-warning]").hidden'),false);
 assert.equal(await b.run('document.querySelector("[name=credential]").closest("label").hidden'),true);
 await b.run('document.querySelector("[data-as-auth]").scrollIntoView({block:"center"})');
 await b.screenshot(fileURLToPath(new URL('../../tmp/web-model-config-1280.png',import.meta.url)));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.screenshot(fileURLToPath(new URL('../../tmp/web-model-config-390.png',import.meta.url)));
 assert.equal(await b.run('document.documentElement.scrollWidth<=window.innerWidth'),true);
 assert.deepEqual(b.exceptions,[]);
});


