import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';
test('failed skill initialization exposes copyable diagnostics without exporting learning content',{timeout:60000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.run('MindStellarExperience.skillTree.ready');
 await b.run(`(async()=>{await __mindstellarExperienceApi.commit(d=>{d.skillTree={version:99,privateNote:'do-not-export'};});await MindStellarExperience.skillTree.refresh();Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.copiedDiagnostic=text}});})()`);
 await b.click('[data-skill-diagnostic]');const diagnostic=await b.run('copiedDiagnostic');assert.equal(JSON.parse(diagnostic).component,'skill-tree');assert.match(JSON.parse(diagnostic).error.message,/数据格式/);assert.ok(!diagnostic.includes('do-not-export'));assert.equal(await b.run('__mindstellarExperienceApi.getState().skillTree.privateNote'),'do-not-export');
});
