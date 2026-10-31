import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';
import {pathToFileURL,fileURLToPath} from 'node:url';

test('ordinary skill tree startup and recoverable failure never leave the old empty shell', {timeout:180000}, async t=>{
 const server=await startWebServer({knowledgeFilesystem:false,port:0,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});
 t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());
 const navigate=async url=>{const stamp=String(Math.random());const script=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`window.__startupStamp=${JSON.stringify(stamp)}`});await b.call('Page.navigate',{url});await b.waitFor(`window.__startupStamp===${JSON.stringify(stamp)}&&document.readyState==='complete'`);await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.identifier});};
 const reload=async()=>navigate(await b.run('location.href'));
 const protectedState=()=>b.run(`JSON.stringify((({skillTree,skillProgress,sp,spHistory,tasks,sessions,keyDates,timetable,sleepRecords,exerciseRecords,events})=>({skillTree,skillProgress,sp,spHistory,tasks,sessions,keyDates,timetable,sleepRecords,exerciseRecords,events}))(JSON.parse(localStorage.getItem('studyCockpitData_v2'))))`);
 const open=async()=>{await b.click('[aria-label="打开设置"]');await b.click('[data-settings-section="plugins"]');await b.click('[data-plugin-open="skill-tree"]');};
 for(const [name,url]of [['file',pathToFileURL(fileURLToPath(new URL('../知星MindStellar-v1.0.html',import.meta.url))).href],['server',server.entryUrl]]){
  await t.test(name+' fresh install, open and reload through normal UI',async()=>{
   await b.call('Network.setBlockedURLs',{urls:['https://*']});await navigate(url);await b.waitFor('!!window.MindStellarExperience');
   await b.click('[aria-label="打开设置"]');await b.click('[data-settings-section="plugins"]');await b.click('[aria-label="安装技能树"]');await b.waitFor('!!document.querySelector("[data-plugin-open=skill-tree]")');await b.click('[data-plugin-open="skill-tree"]');
   await b.waitFor('document.querySelectorAll("[data-skill-node]").length===92');
   assert.match(await b.run('document.querySelector(".skill-toolbar h2").textContent'),/个人技能树/);
   if(name==='server'){await b.screenshot(new URL('../../.superpowers/blank-skill-tree-2026-10-23/normal-desktop.png',import.meta.url));}
   const before=await b.run('JSON.stringify(__mindstellarExperienceApi.getState().skillTree)');await reload();await b.waitFor('!!window.MindStellarExperience');await open();await b.waitFor('document.querySelectorAll("[data-skill-node]").length===92');assert.equal(await b.run('JSON.stringify(__mindstellarExperienceApi.getState().skillTree)'),before);
  });
 }
 await t.test('delayed startup displays loading and completes without a second open',async()=>{
  // Delay the host persistence boundary; normal startup still constructs the real runtime.
  await b.run(`{const d=JSON.parse(localStorage.getItem('studyCockpitData_v2'));delete d.skillTree;localStorage.setItem('studyCockpitData_v2',JSON.stringify(d));}`);
  const hook=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`{let api;const gate=new Promise(resolve=>window.__releaseStartup=resolve);Object.defineProperty(window,'__mindstellarExperienceApi',{configurable:true,get:()=>api,set:value=>{api=value;const commit=api.commit;api.commit=async(...args)=>{await gate;return commit(...args);};}});}`});
  try {await reload();await b.waitFor('!!window.MindStellarExperience');await open();assert.equal(await b.run('document.querySelector("#page-tree [data-skill-status]")?.dataset.skillStatus'),'loading');await b.run('__releaseStartup()');await b.waitFor('document.querySelectorAll("[data-skill-node]").length===92');assert.equal(await b.run('MindStellarExperience.skillTree.isReady()'),true);}
  finally {await b.run('window.__releaseStartup?.()');await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});}
 });
 await t.test('missing runtime has a reload recovery action and preserves stored data',async()=>{
  const before=await b.run('localStorage.getItem("studyCockpitData_v2")');await b.call('Network.setBlockedURLs',{urls:['https://*','*learning-workspace-runtime.js*']});await reload();await open();
  assert.equal(await b.run('!!document.querySelector("#page-tree [data-skill-retry]")'),true);
  assert.match(await b.run('document.querySelector("#page-tree").textContent'),/重新加载/);assert.equal(await b.run('localStorage.getItem("studyCockpitData_v2")'),before);
  await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.click('[data-skill-retry]');await b.waitFor('!!window.MindStellarExperience');await open();await b.waitFor('document.querySelectorAll("[data-skill-node]").length===92');
 });
 await t.test('invalid persisted tree shows recovery without replacing the data',async()=>{
  await b.call('Network.setBlockedURLs',{urls:['https://*']});
  await b.run(`{const d=JSON.parse(localStorage.getItem('studyCockpitData_v2'));d.skillTree={version:1,retained:'preserve-me'};localStorage.setItem('studyCockpitData_v2',JSON.stringify(d));}`);
  const before=await protectedState();await reload();await b.waitFor('!!window.MindStellarExperience');await open();await b.waitFor('!!MindStellarExperience.skillTree.error()');
  assert.equal(await b.run('!!document.querySelector("#page-tree [data-skill-retry]")'),true);assert.match(await b.run('document.querySelector("#page-tree").textContent'),/数据管理/);assert.equal(await protectedState(),before);
  await b.click('[data-skill-retry]');await b.waitFor('!!MindStellarExperience.skillTree.error()');assert.equal(await protectedState(),before);
  await b.screenshot(new URL('../../.superpowers/blank-skill-tree-2026-10-23/failure-desktop.png',import.meta.url));
  await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await b.screenshot(new URL('../../.superpowers/blank-skill-tree-2026-10-23/failure-narrow.png',import.meta.url));
  await b.click('[aria-label="打开设置"]');await b.click('[data-settings-section="other"]');await b.click('.settings-appearance-card summary');await b.click('[data-appearance-mode="dark"]');await open();
  await b.screenshot(new URL('../../.superpowers/blank-skill-tree-2026-10-23/failure-narrow-dark.png',import.meta.url));
  assert.equal(await b.run('document.documentElement.dataset.appearanceScheme'),'dark');
  assert.ok(await b.run('(()=>{const r=document.querySelector("#page-tree [data-skill-retry]").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()'));
 });
 assert.deepEqual(b.exceptions,[]);
});
