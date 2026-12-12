import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('previous release cached official plugins upgrade without losing learning data',{timeout:120000},async t=>{
 const baseline=new URL('../../tmp/mindstellar-github-login-2026-11-16.zip',import.meta.url);
 let zip;try{zip=await JSZip.loadAsync(await readFile(baseline));}catch(error){if(error.code==='ENOENT'){t.skip('previous release artifact required for upgrade acceptance');return;}throw error;}
 const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.plugins');await b.run('MindStellarExperience.ready');await b.click('[data-onboarding-action=exit]');
 for(const id of ['skill-tree','knowledge-base','ai-advisor','theme-appearance']){
  const pkg=JSON.parse(await zip.file('plugins/'+id+'.mindplugin').async('string'));
  await b.run(`(async()=>{const pkg=${JSON.stringify(pkg)};await MindStellarExperience.plugins.store.put(pkg);await __mindstellarExperienceApi.commit(d=>{d.settings.plugins[pkg.manifest.id]={status:'installed',enabled:true,visible:true,version:pkg.manifest.version};});})()`);
 }
 await b.run(`__mindstellarExperienceApi.commit(d=>{d.sp=47;d.sessions.push({id:'upgrade-retained',startAt:'2026-11-16T01:00:00Z',createdAt:'2026-11-16T01:00:00Z',updatedAt:'2026-11-16T01:00:00Z',durationSec:1200,mode:'focus30',log:'升级前学习记录',skillNodes:[]});})`);
 const before=await b.run('JSON.stringify({sp:__mindstellarExperienceApi.getState().sp,sessions:__mindstellarExperienceApi.getState().sessions})');
 await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.plugins');await b.run('MindStellarExperience.ready');
 for(const id of ['skill-tree','knowledge-base','ai-advisor','theme-appearance']){
  const result=await b.run(`(async()=>{await MindStellarExperience.plugins.ensure(${JSON.stringify(id)});const pkg=await MindStellarExperience.plugins.store.get(${JSON.stringify(id)}),entry=MindStellarExperience.plugins.catalog.find(p=>p.id===${JSON.stringify(id)});return {stored:pkg.manifest.version,current:entry.version,state:__mindstellarExperienceApi.getState().settings.plugins[entry.id].version};})()`);
  assert.equal(result.stored,result.current,id);assert.equal(result.state,result.current,id);
 }
 assert.equal(await b.run('JSON.stringify({sp:__mindstellarExperienceApi.getState().sp,sessions:__mindstellarExperienceApi.getState().sessions})'),before);
 await b.run('MindStellarExperience.plugins.open("skill-tree")');await b.waitFor('!!document.querySelector("[data-action=share-tree]")');
 await b.run('MindStellarExperience.plugins.open("knowledge-base")');await b.waitFor('!!document.querySelector("#knowledge-workspace-frame").contentWindow.knowledgeWorkspace');assert.deepEqual(b.exceptions,[]);
});
