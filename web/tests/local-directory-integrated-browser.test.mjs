import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';
import {createLocalDirectoryHost} from '../server/local-directory-host.mjs';

test('full main shell saves and restores latest records/SP without installed plugins; stale reload cannot replace newest directory', {timeout:120000},async t=>{
 const temporary=await mkdtemp(path.join(os.tmpdir(),'mindstellar-directory-integrated-'));t.after(()=>rm(temporary,{recursive:true,force:true}));const selected=path.join(temporary,'directory');await mkdir(selected);
 const localDirectory=createLocalDirectoryHost({dataDir:temporary,picker:async()=>selected});
 const server=await startWebServer({dataDir:temporary,port:0,knowledgeFilesystem:false,localDirectory,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});t.after(()=>server.close());
 const bundle=await build({entryPoints:[fileURLToPath(new URL('../modules/learning-workspace-runtime-entry.mjs',import.meta.url))],bundle:true,write:false,format:'iife',platform:'browser',target:'es2020'});
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*','*learning-workspace-runtime.js*']});
 const load=async()=>{const stamp=String(Math.random());const marker=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__directoryLoadStamp='+JSON.stringify(stamp)});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor(`window.__directoryLoadStamp===${JSON.stringify(stamp)}&&document.readyState==='complete'&&!!window.__mindstellarExperienceApi`);await b.run(bundle.outputFiles[0].text);await b.waitFor('!!window.MindStellarExperience?.data');await b.run('(async()=>{await MindStellarExperience.ready;})()');await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:marker.identifier});};
 await load();await b.run('openSettings();selectSettingsSection("data");window.qaOldPrimary=JSON.stringify(__mindstellarExperienceApi.getState());');
 assert.equal(await b.run('Object.values(__mindstellarExperienceApi.getState().settings.plugins).some(p=>p.status==="installed")'),false);
 await b.click('[data-dm-action=directory-choose]');await b.waitFor('MindStellarExperience.data.directory.status().phase==="updated"');
 const oldPrimary=await b.run('qaOldPrimary');
 await b.run(`__mindstellarExperienceApi.commit(d=>{d.sp=77;d.sessions.push({id:'directory-integrated-latest',startAt:'2026-11-10T00:00:00.000Z',createdAt:'2026-11-10T00:00:00.000Z',updatedAt:'2026-11-10T00:00:00.000Z',durationSec:900,focus:4,log:'原始记录'});})`);
 await b.run(`__mindstellarExperienceApi.commit(d=>{d.sessions.find(row=>row.id==='directory-integrated-latest').log='修订后的学习记录';})`);
 await b.waitFor('MindStellarExperience.data.directory.status().phase==="updated"');
 assert.equal(await b.run('(async()=>JSON.parse((await MindStellarExperience.data.directory.history())[0].text).sp)()'),77);
 assert.equal(await b.run('performance.getEntriesByType("resource").filter(r=>r.name.includes("/api/local-directory/session")).length'),1);
 await load();
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),77);
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sessions.find(row=>row.id==="directory-integrated-latest").log'),'修订后的学习记录');
 try{await b.waitFor('MindStellarExperience.data.directory.status().phase==="updated"');}catch(error){
  const differences=await b.run(`(async()=>{const before=JSON.parse((await MindStellarExperience.data.directory.history())[0].text),after=__mindstellarExperienceApi.getState(),changes=[];function diff(a,b,path){if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const key of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[key],b[key],path+'.'+key);}else if(a!==b&&changes.length<30)changes.push({path,before:a,after:b});}diff(before,after,'state');return changes;})()`);
  throw new Error(error.message+' '+JSON.stringify(differences));
 }
 await b.run("localStorage.removeItem('studyCockpitData_v2')");await load();
 try{await b.waitFor('__mindstellarExperienceApi.getState().sp===77&&MindStellarExperience.data.directory.status().phase==="updated"');}catch(error){
   const detail=await b.run(`(()=>{const api=__mindstellarExperienceApi, current=api.getState(), initial=api.getDirectoryStartupState(), changes=[];
     function diff(a,b,p){if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const key of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[key],b[key],p+'.'+key);}else if(a!==b&&changes.length<20)changes.push({path:p,before:a,after:b});}
     diff(initial,current,'state');return {directory:MindStellarExperience.data.directory.status(),sp:current.sp,pristine:api.isDirectoryPrimaryPristine(current),changes};})()`);
   throw Error(error.message+' '+JSON.stringify(detail));
 }
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sessions.find(row=>row.id==="directory-integrated-latest").log'),'修订后的学习记录');
 await b.run(`localStorage.setItem('studyCockpitData_v2',${JSON.stringify(oldPrimary)})`);await load();await b.waitFor('MindStellarExperience.data.directory.status().phase==="different"');
 await b.run('__mindstellarExperienceApi.commit(d=>{d.settings.directoryStartupProbe=true;})');await b.run('new Promise(resolve=>setTimeout(resolve,1400))');
 assert.equal(await b.run('(async()=>JSON.parse((await MindStellarExperience.data.directory.history())[0].text).sp)()'),77);
 assert.notEqual(await b.run('__mindstellarExperienceApi.getState().sp'),77);
 await b.run('openSettings();selectSettingsSection("data")');await b.click('[data-dm-action=directory-history]');await b.waitFor('!!document.querySelector(".msdm-dialog .msdm-list button")');await b.click('.msdm-dialog .msdm-list button');assert.notEqual(await b.run('__mindstellarExperienceApi.getState().sp'),77);
 await b.click('[data-dm-action=restore]');assert.notEqual(await b.run('__mindstellarExperienceApi.getState().sp'),77);await b.click('[data-dm-action=confirm-restore]');await b.waitFor('__mindstellarExperienceApi.getState().sp===77&&!document.querySelector(".msdm-dialog")');
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sessions.at(-1).id'),'directory-integrated-latest');
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sessions.at(-1).log'),'修订后的学习记录');
 const count=await b.run('(async()=>(await MindStellarExperience.data.directory.history()).length)()');
 await b.run('__mindstellarExperienceApi.commit(d=>{d.settings.directoryTimerProbe=1;},{kind:"timer-checkpoint"})');await b.run('new Promise(resolve=>setTimeout(resolve,1400))');assert.equal(await b.run('(async()=>(await MindStellarExperience.data.directory.history()).length)()'),count);
 await b.run('__mindstellarExperienceApi.commit(d=>{d.settings.directoryTimerProbe=2;},{kind:"timer-action"})');await b.waitFor('MindStellarExperience.data.directory.status().phase==="updated"');assert.equal(await b.run('(async()=>JSON.parse((await MindStellarExperience.data.directory.history())[0].text).settings.directoryTimerProbe)()'),2);
 // Exercise the actual main-shell native transaction branch with an explicit
 // delayed/failing storage fixture. This is not a device/SQLite acceptance test.
 await b.run(`window.__mindstellarPrimaryStorage='sqlite';window.__mindstellarNativeStorage={saveState:async()=>new Promise(resolve=>window.qaReleaseNative=resolve)};window.qaNativeCommit=__mindstellarExperienceApi.commit(d=>{d.sp=88;},{kind:'timer-action'});void 0;`);
 await b.waitFor('typeof qaReleaseNative==="function"');assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),77);assert.equal(await b.run('(async()=>JSON.parse((await MindStellarExperience.data.directory.history())[0].text).sp)()'),77);
 await b.run('(async()=>{qaReleaseNative();await qaNativeCommit;})()');await b.waitFor('MindStellarExperience.data.directory.status().phase==="updated"');assert.equal(await b.run('(async()=>JSON.parse((await MindStellarExperience.data.directory.history())[0].text).sp)()'),88);
 await b.run(`(async()=>{__mindstellarNativeStorage.saveState=async()=>{throw Error('fixture disk failure');};try{await __mindstellarExperienceApi.commit(d=>{d.sp=99;});}catch{window.qaNativeFailed=true;}window.__mindstellarPrimaryStorage='web';})()`);
 assert.equal(await b.run('qaNativeFailed'),true);assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),88);assert.equal(await b.run('(async()=>JSON.parse((await MindStellarExperience.data.directory.history())[0].text).sp)()'),88);
 // Hold the native bootstrap while loading the workspace, then attach a
 // transactional fixture to exercise the real empty-SQLite startup path.
 await b.run("localStorage.removeItem('studyCockpitData_v2')");
 const nativeBoot=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:
   "window.__mindstellarNativeStorageBootstrap=new Promise(resolve=>window.qaFinishNativeBootstrap=resolve)"});
 await load();
 assert.equal(await b.run('MindStellarExperience.data.directory.status().phase'),'unconfigured');
 await b.run(`(()=>{const page=__mindstellarPageBridge;
   page.attachNativeStorage({mode:'sqlite',primaryWasEmpty:page.wasDirectoryPrimaryAbsentAtStartup(),
     state:structuredClone(page.getState()),saveState:async()=>{},
     repository:{replaceState:async next=>{window.qaRecoveredNative=structuredClone(next);}}});
   qaFinishNativeBootstrap();})()`);
 await b.waitFor('MindStellarExperience.data.directory.status().phase==="updated"');
 assert.equal(await b.run('qaRecoveredNative.sp'),88);
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),88);
 await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:nativeBoot.identifier});
 assert.deepEqual(b.exceptions,[]);
});

