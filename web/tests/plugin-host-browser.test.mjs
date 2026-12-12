import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

async function launch(t){
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));"});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.plugins');await b.run('MindStellarExperience.ready.then(()=>true)');return {b,server};
}
async function reload(b){const origin=await b.run('performance.timeOrigin');await b.call('Page.reload');await b.waitFor(`performance.timeOrigin!==${origin}&&!!window.MindStellarExperience?.navigation&&!!window.MindStellarExperience?.ready`);await b.run('MindStellarExperience.ready.then(()=>true)');}
test('official packages actually install, restore from IDB, dispose and uninstall without changing learning data',{timeout:180000},async t=>{
 const {b,server}=await launch(t);
 assert.equal(await b.run(`performance.getEntriesByType('resource').some(r=>r.name.includes('.mindplugin')||r.name.includes('timetable-import-content'))`),false);
 await b.run(`__mindstellarExperienceApi.workspace.settings('plugins')`);
 await b.waitFor(`MindStellarExperience.plugins.catalog.every(item=>document.querySelector('[data-plugin-id="'+item.id+'"]'))&&!!document.querySelector('[data-plugin-id="mindstellar-browser"]')`);
 await b.run(`MindStellarExperience.plugins.install('skill-tree').then(()=>true)`);
 assert.equal(await b.run(`MindStellarExperience.skillTree.isReady()`),true);
 await b.run(`MindStellarExperience.plugins.open('skill-tree').then(()=>true)`);await b.waitFor('!!document.querySelector("#page-tree.active [data-skill-node]")');
 await b.run(`MindStellarExperience.plugins.install('knowledge-base').then(()=>true)`);await b.run(`MindStellarExperience.plugins.open('knowledge-base').then(()=>true)`);
 await b.waitFor(`!!document.querySelector('#knowledge-workspace-frame').contentWindow?.knowledgeWorkspace`);
 assert.equal(await b.run(`document.querySelector('#knowledge-workspace-frame').hasAttribute('srcdoc')`),true);
 await b.run(`MindStellarExperience.plugins.install('ai-advisor').then(()=>true)`);await b.run(`MindStellarExperience.plugins.open('ai-advisor').then(()=>true)`);await b.waitFor('!!document.querySelector("#page-ai-advisor.active #ai-advisor-window")');
 await b.run(`__mindstellarExperienceApi.commit(d=>{d.sp=41;d.sessions.push({id:'plugin-retained',startAt:'2026-11-10T01:00:00Z',endAt:'2026-11-10T01:30:00Z',createdAt:'2026-11-10T01:00:00Z',updatedAt:'2026-11-10T01:00:00Z',durationSec:1800,mode:'focus30',focus:3,log:'原学习记录',skillNodes:[]});}).then(()=>true)`);
 const before=await b.run(`JSON.stringify({sessions:__mindstellarExperienceApi.getState().sessions,sp:__mindstellarExperienceApi.getState().sp,skillTree:__mindstellarExperienceApi.getState().skillTree})`);
 await reload(b);
 assert.equal(await b.run(`MindStellarExperience.plugins.hasRuntime('skill-tree')&&MindStellarExperience.plugins.hasRuntime('ai-advisor')`),true);
 assert.equal(await b.run(`performance.getEntriesByType('resource').filter(r=>r.name.includes('.mindplugin')).length`),0);
 await b.run(`MindStellarExperience.plugins.uninstall('ai-advisor').then(()=>true)`);
 assert.equal(await b.run('document.querySelectorAll("[data-ai-advisor-root]").length'),0);
 await b.run(`MindStellarExperience.plugins.uninstall('knowledge-base').then(()=>true)`);assert.equal(await b.run(`document.querySelector('#knowledge-workspace-frame').hasAttribute('srcdoc')`),false);
 await b.run(`MindStellarExperience.plugins.uninstall('skill-tree').then(()=>true)`);
 assert.equal(await b.run(`MindStellarExperience.plugins.store.list().then(rows=>rows.length)`),0);
 assert.equal(await b.run(`JSON.stringify({sessions:__mindstellarExperienceApi.getState().sessions,sp:__mindstellarExperienceApi.getState().sp,skillTree:__mindstellarExperienceApi.getState().skillTree})`),before);
 await reload(b);
 assert.equal(await b.run(`document.querySelectorAll('[data-plugin-code]').length`),0);
 assert.equal(await b.run(`performance.getEntriesByType('resource').filter(r=>r.name.includes('.mindplugin')).length`),0);
 await b.run(`MindStellarExperience.plugins.install('skill-tree').then(()=>true)`);
 assert.equal(await b.run(`__mindstellarExperienceApi.getState().sessions.find(s=>s.id==='plugin-retained').log`),'原学习记录');assert.equal(await b.run(`__mindstellarExperienceApi.getState().sp`),41);
 assert.deepEqual(b.exceptions,[]);
});

test('imported thirdparty runs in an opaque sandbox with only its own retained storage',{timeout:120000},async t=>{
 const {b}=await launch(t);
 const pkg={manifest:{schemaVersion:1,apiVersion:1,id:'sandbox-test',name:'自定义练习',version:'1.0.0',description:'本地练习',tags:['学习'],kind:'sandbox',entry:'index.html'},files:{'index.html':`<h1>自定义练习</h1><button id="write">保存进度</button><output id="status"></output><script>try{parent.document.body.dataset.escaped='yes'}catch{document.body.dataset.isolated='yes'};document.querySelector('#write').onclick=async()=>{await mindstellar.storage.set('count',9);document.querySelector('#status').textContent='已保存'};mindstellar.storage.get('count').then(v=>document.querySelector('#status').textContent=String(v));<\/script>`}};
 await b.run(`MindStellarExperience.plugins.importPackage(${JSON.stringify(JSON.stringify(pkg))}).then(()=>true)`);
 await b.waitFor('!!document.querySelector("[data-nav-page=plugin-sandbox-test]")');await b.click('[data-nav-page="plugin-sandbox-test"]');await b.waitFor('!!document.querySelector("#page-plugin-sandbox-test.active")');
 await b.waitFor(`document.querySelector('#page-plugin-sandbox-test iframe')?.dataset.runtimeReady==='true'`);
 const targets=await b.call('Target.getTargets'),target=targets.targetInfos.find(item=>item.type==='iframe'&&item.url==='about:srcdoc');assert.ok(target,JSON.stringify(targets));
 const {sessionId}=await b.call('Target.attachToTarget',{targetId:target.targetId,flatten:true});
 const run=async expression=>(await b.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId)).result.value;
 assert.equal(await run('document.body.dataset.isolated'),'yes');assert.equal(await b.run('document.body.dataset.escaped'),undefined);
 await run(`document.querySelector('#write').click()`);await b.waitFor(`__mindstellarExperienceApi.getState().pluginData?.['sandbox-test']?.count===9`);
 assert.equal(await b.run(`document.querySelector('#page-plugin-sandbox-test iframe').getAttribute('sandbox')`),'allow-scripts');
 await b.run("switchPage('settings');selectSettingsSection('permissions')");
 await b.waitFor(`!!document.querySelector('[data-pc="plugin:sandbox-test"]')`);
 await b.click('[data-pc="plugin:sandbox-test"]');await b.waitFor("!!document.querySelector('[data-pref=storage]')");
 await b.click('[data-pref=storage]');await b.waitFor(`__mindstellarExperienceApi.getState().settings.plugins['sandbox-test'].ownStorage===false`);
 assert.match(await run("mindstellar.storage.set('count',12).then(()=>'unexpected',e=>e.message)"),/权限/);
 assert.match(await run("mindstellar.storage.get('count').then(()=>'unexpected',e=>e.message)"),/权限/);
 assert.equal(await b.run(`__mindstellarExperienceApi.getState().pluginData['sandbox-test'].count`),9);
 await b.click('[data-pref=storage]');await b.waitFor(`__mindstellarExperienceApi.getState().settings.plugins['sandbox-test'].ownStorage===true`);
 assert.equal(await run("mindstellar.storage.get('count')"),9);
 await b.screenshot(new URL('../../tmp/plugin-sandbox-desktop.png',import.meta.url));
 await b.run(`MindStellarExperience.plugins.uninstall('sandbox-test').then(()=>true)`);assert.equal(await b.run(`__mindstellarExperienceApi.getState().pluginData['sandbox-test'].count`),9);
 await b.run(`MindStellarExperience.plugins.importPackage(${JSON.stringify(JSON.stringify(pkg))}).then(()=>true)`);await b.run(`MindStellarExperience.plugins.open('sandbox-test').then(()=>true)`);assert.equal(await b.run(`__mindstellarExperienceApi.getState().pluginData['sandbox-test'].count`),9);
 assert.deepEqual(b.exceptions,[]);
});
