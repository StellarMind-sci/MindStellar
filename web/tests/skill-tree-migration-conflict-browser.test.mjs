import test from 'node:test';
import assert from 'node:assert/strict';
import {migrateSkillTreeState,mutateSkillTreeState} from '../modules/skill-tree-domain.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
import {startWebServer} from '../server/main.mjs';

test('single migrated tree containing one curriculum opens and reloads without losing learning authority',{timeout:120000},async t=>{
 const seed={sp:100,spHistory:[],settings:{plugins:{'skill-tree':{status:'installed',enabled:true,visible:true}}}};
 migrateSkillTreeState(seed,Array.from({length:31},(_,i)=>({id:'old-'+i,name:'已有能力'+i,hours:1})));
 mutateSkillTreeState(seed,{type:'template.apply',mode:'append',templateId:'builtin-csdiy-cs'});
 for(let i=0;i<22;i++)mutateSkillTreeState(seed,{type:'learning.allocate',sourceId:'saved-'+i,totalMinutes:1,allocations:[{nodeId:'old-'+i,phaseId:seed.skillTree.nodes.find(n=>n.id==='old-'+i).activePhaseId,minutes:1}]});
 assert.equal(seed.skillTree.nodes.length,145);assert.equal(seed.skillTree.allocations.length,22);
 const original=structuredClone(seed.skillTree);
 const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});
 const hook=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('studyCockpitData_v2',${JSON.stringify(JSON.stringify(seed))});`});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});await b.run('MindStellarExperience.skillTree.ready');
 assert.equal(await b.run('MindStellarExperience.skillTree.isReady()'),true);
 await b.click('[data-nav-page="skill-tree"]');await b.waitFor('!!document.querySelector("#page-tree.active .skill-node")');
 const result=await b.run('structuredClone(__mindstellarExperienceApi.getState().skillTree)');assert.equal(result.trees.filter(t=>!t.archived).length,2);assert.equal(result.migration.version,2);
 for(const key of ['nodes','phases','allocations','learningSources','accessGrants']){const ids=new Set(original[key].map(r=>r.id));assert.deepEqual(result[key].filter(r=>ids.has(r.id)),original[key],key);}
 await b.screenshot(new URL('../../tmp/skill-tree-migration-recovered.png',import.meta.url));
 await b.run('window.beforeMigrationReload=true');await b.call('Page.reload');await b.waitFor('!window.beforeMigrationReload&&!!window.MindStellarExperience?.skillTree');await b.run('MindStellarExperience.skillTree.ready');assert.equal(await b.run('MindStellarExperience.skillTree.isReady()'),true);assert.deepEqual(await b.run('__mindstellarExperienceApi.getState().skillTree'),result);assert.deepEqual(b.exceptions,[]);
});
