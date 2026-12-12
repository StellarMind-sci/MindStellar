import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';
import {createSkillTreeData,mutateSkillTreeState} from '../modules/skill-tree-domain.mjs';
import {BUILTIN_SKILL_TREE_TEMPLATES} from '../modules/skill-tree-templates.mjs';
import {readImportBackup} from '../modules/timetable-importers.mjs';

const evidence=new URL('../../docs/qa/cs-curriculum-2026-11-02/',import.meta.url);
const openTree=async b=>{await b.click('[aria-label="打开设置"]');await b.click('[data-settings-section="plugins"]');await b.click('[data-plugin-open="skill-tree"]');};
const matrix=[['desktop-light',1280,false,14],['desktop-dark',1280,true,14],['narrow-light',390,false,14],['narrow-dark',390,true,14],['desktop-large',1280,false,21],['narrow-large',390,false,21]];

for(const template of BUILTIN_SKILL_TREE_TEMPLATES)test(`${template.id}: normal UI applies curriculum, retries storage failure and preserves resources after reload`,{timeout:180000},async t=>{
 mkdirSync(evidence,{recursive:true});
 const server=await startWebServer({knowledgeFilesystem:false,port:0,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});
 const seed={version:2,sp:58,spHistory:[],tasks:[],events:[],sessions:[],keyDates:[],skillProgress:{},skillTree:createSkillTreeData(),settings:{plugins:{'skill-tree':{status:'installed',enabled:true}}}};
 const hook=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('studyCockpitData_v2',${JSON.stringify(JSON.stringify(seed))});`});
 await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});await b.run('MindStellarExperience.skillTree.ready');
 assert.equal(await b.run('__mindstellarExperienceApi.isNative()'),false);
 await openTree(b);await b.click('[data-action=templates]');await b.click('[data-action=course-plans]');
 assert.equal(await b.run('document.querySelectorAll("[data-template]").length'),2);
 assert.equal(await b.run('!!document.querySelector("[data-template=builtin-learning]")'),false);
 await b.screenshot(new URL(`${template.id}-chooser.png`,evidence));
 const before=await b.run('localStorage.getItem("studyCockpitData_v2")');
 await b.run(`window.denyTemplateSave=true;window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='studyCockpitData_v2'&&window.denyTemplateSave)throw new DOMException('Quota exceeded','QuotaExceededError');return originalSetItem.call(this,k,v)};`);
 await b.click(`[data-template=${template.id}]`);await b.waitFor('!!document.querySelector(".skill-dialog [role=alert]").textContent');
 assert.equal(await b.run('localStorage.getItem("studyCockpitData_v2")'),before);
 assert.equal(await b.run('__mindstellarExperienceApi.getState().skillTree.nodes.length'),0);
 assert.equal(await b.run(`document.querySelector('[data-template=${template.id}]').disabled`),false);
 await b.run('window.denyTemplateSave=false');await b.click(`[data-template=${template.id}]`);
 await b.waitFor(`__mindstellarExperienceApi.getState().skillTree.nodes.length===${template.nodes.length}`);
 const applied=await b.run('structuredClone(__mindstellarExperienceApi.getState())');
 assert.equal(applied.sp,58);assert.deepEqual(applied.skillTree.nodes.map(n=>n.externalLinks),template.nodes.map(n=>n.externalLinks));
 assert.equal(await b.run('document.querySelector(".skill-detail h3").textContent'),template.nodes.find(n=>n.id===template.routes[0].nodeIds[0]).title);
 // Save a personal copy through the dialog, then reload the actual host persistence.
 await b.click('[data-action=templates]');await b.click('[data-action=course-plans]');await b.click('[data-action=save-template]');await b.fill('[name=title]','我的课程地图');await b.click('[data-action=save-form]');
 await b.waitFor('__mindstellarExperienceApi.getState().skillTree.templates.length===1');
 const saved=await b.run('JSON.stringify(__mindstellarExperienceApi.getState().skillTree)');
 await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.run('MindStellarExperience.skillTree.ready');await openTree(b);
 assert.equal(await b.run('JSON.stringify(__mindstellarExperienceApi.getState().skillTree)'),saved);
 const records=[];
 for(const [name,width,dark,size] of matrix){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390});
  await b.run(`(()=>{openSettings();selectSettingsSection('other');document.querySelector('[data-appearance-mode=${dark?'dark':'light'}]').click();const control=document.querySelector('[data-appearance-size]');control.value='${size}';control.dispatchEvent(new Event('input',{bubbles:true}));control.dispatchEvent(new Event('change',{bubbles:true}));switchPage('tree');})()`);
  await b.click('[data-action=templates]');await b.click('[data-action=course-plans]');
  const dialog=await b.run(`(()=>{const el=document.querySelector('.skill-dialog');return {width:el.clientWidth,scroll:el.scrollWidth,right:el.getBoundingClientRect().right}})()`);
  assert.ok(dialog.scroll<=dialog.width+1&&dialog.right<=width+1);
  if(name==='narrow-large')await b.screenshot(new URL(`${template.id}-chooser-large.png`,evidence));
  await b.click('[data-action=close-dialog]');
  await b.run(`(()=>{const route=document.querySelector('[data-route-picker]');route.value=route.options[2].value;route.dispatchEvent(new Event('change'));})()`);
  await b.waitFor('__mindstellarExperienceApi.getState().skillTree.viewState.currentRouteId===document.querySelector("[data-route-picker]").value');
  await b.run(`(()=>{const current=__mindstellarExperienceApi.getState().skillTree;const route=current.routes.find(r=>r.id===current.viewState.currentRouteId);MindStellarExperience.skillTree.openNode(route.nodeIds[0]);})()`);
  assert.equal(await b.run('document.querySelector(".skill-phase-description").open'),false);
  await b.click('.skill-phase-description summary');assert.match(await b.run('document.querySelector(".skill-phase-description").textContent'),/预计投入/);await b.click('.skill-phase-description summary');
  const edgeCount=await b.run(`(()=>{const d=__mindstellarExperienceApi.getState().skillTree,r=d.routes.find(r=>r.id===d.viewState.currentRouteId);return {actual:document.querySelectorAll('.skill-edges path').length,expected:d.nodes.filter(n=>[...document.querySelectorAll('[data-skill-node]')].some(el=>el.dataset.skillNode===n.id)).reduce((sum,n)=>sum+n.prerequisites.length,0)}})()`);assert.equal(edgeCount.actual,edgeCount.expected);
  const view=await b.run(`(()=>{const el=document.querySelector('.skill-detail'),r=el.getBoundingClientRect();return {width:innerWidth,scroll:document.documentElement.scrollWidth,left:r.left,right:r.right,links:[...el.querySelectorAll('a')].map(a=>a.href),font:getComputedStyle(el.querySelector('h3')).fontSize,bg:getComputedStyle(el).backgroundColor}})()`);
  assert.ok(view.scroll<=width+1&&view.left>=-1&&view.right<=width+1);assert.ok(view.links.length>0);
  records.push({name,...view});await b.screenshot(new URL(`${template.id}-${name}.png`,evidence));
  await b.click('[data-action=close-detail]');
 }
 const state=await b.run('structuredClone(__mindstellarExperienceApi.getState())');
 const backup=JSON.stringify(state);const backupPath=new URL(`${template.id}-synthetic-backup.json`,evidence);writeFileSync(backupPath,backup);
 const roundtrip=readImportBackup(backup).data;assert.deepEqual(roundtrip.skillTree.nodes,state.skillTree.nodes);assert.deepEqual(roundtrip.skillTree.templates,state.skillTree.templates);
 await b.click('[aria-label="打开设置"]');await b.click('[data-settings-section="data"]');await b.click('[data-dm-action=import]');
 const {root}=await b.call('DOM.getDocument');const {nodeId}=await b.call('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-dm-file]'});
 await b.call('DOM.setFileInputFiles',{nodeId,files:[fileURLToPath(backupPath)]});await b.waitFor('!!document.querySelector("[data-dm-action=restore]")');
 await b.click('[data-dm-action=restore]');await b.click('[data-dm-action=confirm-restore]');await b.waitFor('!document.querySelector("[data-dm-action=confirm-restore]")');
 assert.deepEqual(await b.run('__mindstellarExperienceApi.getState().skillTree.templates'),state.skillTree.templates);
 assert.deepEqual(await b.run('__mindstellarExperienceApi.getState().skillTree.nodes'),state.skillTree.nodes);
 writeFileSync(new URL(`${template.id}-matrix.json`,evidence),JSON.stringify(records,null,2));
 assert.deepEqual(b.exceptions,[]);
});

test('both curricula append through normal UI without replacing personal nodes or learning',{timeout:90000},async t=>{
 const server=await startWebServer({knowledgeFilesystem:false,port:0,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},provider:{},vault:{load:async()=>null,save:async()=>{},clear:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});
 const seed={version:2,sp:58,spHistory:[],tasks:[],events:[],sessions:[],keyDates:[],skillProgress:{},skillTree:createSkillTreeData(),settings:{plugins:{'skill-tree':{status:'installed',enabled:true}}}};
 mutateSkillTreeState(seed,{type:'tree.create',data:{id:'personal',title:'我的技能'}});
 mutateSkillTreeState(seed,{type:'node.create',data:{id:'personal-node',title:'已有能力',notes:'合成个人笔记',targetMinutes:180,position:{x:80,y:80}}});
 mutateSkillTreeState(seed,{type:'learning.allocate',sourceId:'synthetic-prior',manual:true,totalMinutes:20,allocations:[{nodeId:'personal-node',minutes:20}]});
 const prior=structuredClone(seed.skillTree);
 const hook=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('studyCockpitData_v2',${JSON.stringify(JSON.stringify(seed))});`});
 await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});await b.run('MindStellarExperience.skillTree.ready');await openTree(b);
 let count=1;
 for(const template of BUILTIN_SKILL_TREE_TEMPLATES){
  await b.click('[data-action=templates]');await b.click('[data-action=course-plans]');await b.fill('[name=template-mode]','append');assert.match(await b.run(`document.querySelector('[data-template=${template.id}]').textContent`),/加入当前树/);
  await b.click(`[data-template=${template.id}]`);count+=template.nodes.length;await b.waitFor(`__mindstellarExperienceApi.getState().skillTree.nodes.length===${count}`);
 }
 const current=await b.run('structuredClone(__mindstellarExperienceApi.getState())');assert.equal(current.sp,seed.sp);assert.equal(current.skillTree.activeTreeId,'personal');assert.equal(current.skillTree.trees.length,1);
 assert.deepEqual(current.skillTree.nodes[0],prior.nodes[0]);assert.deepEqual(current.skillTree.allocations,prior.allocations);assert.deepEqual(current.spHistory,seed.spHistory);
 assert.equal(new Set(current.skillTree.nodes.map(n=>`${n.position.x},${n.position.y}`)).size,count);
 const before=JSON.stringify(current.skillTree);await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.run('MindStellarExperience.skillTree.ready');await openTree(b);
 assert.equal(await b.run('JSON.stringify(__mindstellarExperienceApi.getState().skillTree)'),before);assert.deepEqual(b.exceptions,[]);
});
