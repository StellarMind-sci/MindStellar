import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {startOnboardingSourceServer} from './helpers/onboarding-source-server.mjs';

async function appURL(t){const server=await startOnboardingSourceServer();t.after(()=>server.close());return server.entryUrl;}
import {startChrome} from './helpers/chrome-browser.mjs';
import {readImportBackup} from '../modules/timetable-importers.mjs';
import {createSkillTreeData} from '../modules/skill-tree-domain.mjs';
const evidence=new URL('../../.superpowers/compat-recovery-2026-10-31/',import.meta.url);
const html=readFileSync(new URL('../知星MindStellar-v1.0.html',import.meta.url),'utf8');
const start=html.indexOf('const SKILL_TREE_DATA ='),end=html.indexOf('\n};',start)+3;
const builtin=JSON.parse(JSON.stringify(vm.runInNewContext(html.slice(start,end)+';SKILL_TREE_DATA')));
function oldState(){
 const branches=Array.from({length:4},(_,i)=>({id:`synthetic-domain-${i}`,name:`合成领域 ${i+1}`}));
 const nodes=Array.from({length:9},(_,i)=>({id:`synthetic-custom-${i}`,branch:branches[i%4].id,name:`自定义能力 ${i+1}`,hours:5+i,desc:'脱敏能力说明',targets:['可核对目标'],prereqs:i===1?['synthetic-custom-0']:[],resources:[{name:'示例资料',url:'https://example.invalid/reference'}],layer:i%3,posX:Math.floor(i/3)}));
 const skillProgress=Object.fromEntries(builtin.nodes.slice(0,46).map((n,i)=>[n.id,{hoursAccumulated:i%3+0.5,spInjected:i%2,manualNotes:`合成历史笔记 ${i}`,unlocked:i%3===0,history:[{date:'2026-10-01T01:00:00.000Z',hours:i%3+0.5,source:'manual'}]}]));
 return {version:2,sp:58,spHistory:[{date:'2026-10-01',amount:58,reason:'合成期初余额'}],goals:{dailyHours:4,dailyTasks:3},tasks:[{id:'synthetic-task',title:'合成任务'}],events:[],sessions:[{id:'synthetic-session',startAt:'2026-10-01T01:00:00Z',durationSec:600,focus:3,skillNodes:[builtin.nodes[0].id],log:'合成学习记录'}],keyDates:[{id:'synthetic-undated-a',label:'待定考试甲',date:''},{id:'synthetic-undated-b',label:'待定考试乙',date:''}],timetable:{plans:[],semesters:[],courses:[]},skillTree:{branches,nodes},skillProgress,settings:{homepageTabs:['timetable','learning-clock','report'],defaultPage:'timetable',plugins:{'skill-tree':{status:'installed',enabled:true}}}};
}
async function openSection(b,id){
 await b.run("document.querySelector('[data-nav-page=settings]').click()");
 await b.waitFor("document.querySelector('#page-settings.active')");
 await b.click('[data-settings-section="'+id+'"]');
}
async function openTree(b){
 await openSection(b,'plugins');
 const button='[data-action="open"][data-id="skill-tree"]';
 await b.waitFor('!!document.querySelector('+JSON.stringify(button)+')');
 await b.click(button);await b.waitFor("document.querySelector('#page-tree.active')");
 if(await b.run("__mindstellarExperienceApi.getState().skillTree.trees.some(t=>t.id==='legacy-personal'&&t.archived)")){
  await openSection(b,'skills');
  const restore='[data-settings-restore="legacy-personal"]';
  await b.waitFor('!!document.querySelector('+JSON.stringify(restore)+')');await b.click(restore);
  await b.waitFor("__mindstellarExperienceApi.getState().skillTree.activeTreeId==='legacy-personal'");
  await b.run("__mindstellarExperienceApi.workspace.navigate('tree')");
 }
}
const openData=b=>openSection(b,'data');
async function navigate(b,url,seed,extra='',expectFailure=false){
 await b.call('Network.setBlockedURLs',{urls:['https://*']});
 const hook=await b.call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}));localStorage.setItem('studyCockpitData_v2',${JSON.stringify(JSON.stringify(seed))});window.showSaveFilePicker=undefined;${extra}`});
 await b.call('Page.navigate',{url});await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});
 if(expectFailure)await assert.rejects(b.run('MindStellarExperience.skillTree.ready'));else await b.run('MindStellarExperience.skillTree.ready');
}
async function awaitFile(b,folder,previous){
 await b.waitFor(`true`);
 for(let attempt=0;attempt<100;attempt++){
  const event=b.downloads[previous];if(event){const path=new URL(event.suggestedFilename,folder);if(existsSync(path))return path;}
  await new Promise(resolve=>setTimeout(resolve,50));
 }
 throw Error('Expected a real downloaded backup file');
}
async function selectFile(b,path){
 const {root}=await b.call('DOM.getDocument');const {nodeId}=await b.call('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-dm-file]'});
 await b.call('DOM.setFileInputFiles',{nodeId,files:[fileURLToPath(path)]});await b.waitFor('!!document.querySelector("[data-dm-action=restore]")');
}

test('existing legacy data migrates through ordinary UI, reloads and downloads a real backup across viewports',{timeout:150000},async t=>{
 const url=await appURL(t);
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});
 const old=oldState();await navigate(b,url,old);await openTree(b);
 assert.equal(await b.run('MindStellarExperience.skillTree.isReady()'),true,await b.run('MindStellarExperience.skillTree.error()?.message'));
 await b.waitFor('document.querySelectorAll("[data-skill-node]").length===9');
 const migrated=await b.run('structuredClone(__mindstellarExperienceApi.getState())');
 assert.equal(migrated.sp,58);assert.deepEqual(migrated.skillProgress,old.skillProgress);assert.deepEqual(migrated.spHistory,old.spHistory);assert.deepEqual(migrated.keyDates,old.keyDates);assert.deepEqual(migrated.skillTree.migration.legacySnapshot.tree,old.skillTree);
 for(const node of old.skillTree.nodes){const restored=migrated.skillTree.nodes.find(n=>n.id===node.id);assert.equal(restored.title,node.name);assert.deepEqual(restored.externalLinks,node.resources);assert.equal(migrated.skillTree.phases.find(p=>p.nodeId===node.id).targetMinutes,node.hours*60);}
 for(const [id,progress]of Object.entries(old.skillProgress)){const restored=migrated.skillTree.nodes.find(n=>n.id===id),definition=builtin.nodes.find(n=>n.id===id);assert.equal(restored.title,definition.name);assert.equal(restored.notes,progress.manualNotes);assert.equal(restored.archived,true);assert.equal(migrated.skillTree.phases.find(p=>p.nodeId===id).targetMinutes,definition.hours*60);}
 const initialTree=JSON.stringify(migrated.skillTree);await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.run('MindStellarExperience.skillTree.ready');await openTree(b);assert.equal(await b.run('JSON.stringify(__mindstellarExperienceApi.getState().skillTree)'),initialTree);assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),58);
 const matrix=[];
 for(const [name,width,dark,size]of [['desktop-light',1280,false,14],['desktop-dark',1280,true,14],['narrow-light',390,false,14],['narrow-dark',390,true,14],['desktop-large',1280,false,21],['narrow-large',390,false,21]]){
  await b.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390});
  await b.run(`openSettings();selectSettingsSection('appearance');document.querySelector('[data-appearance-mode=${dark?'dark':'light'}]').click();var size=document.querySelector('[data-appearance-size]');size.value='${size}';size.dispatchEvent(new Event('input',{bubbles:true}));size.dispatchEvent(new Event('change',{bubbles:true}));switchPage('tree');var picker=document.querySelector('[data-node-picker]');picker.value='synthetic-custom-0';picker.dispatchEvent(new Event('change'));`);
  await b.waitFor('!document.querySelector(".skill-detail").hidden');
  const view=await b.run(`(()=>{const d=document.querySelector('.skill-detail'),r=d.getBoundingClientRect();return{width:innerWidth,scroll:document.documentElement.scrollWidth,x:r.x,right:r.right,font:getComputedStyle(d.querySelector('h3')).fontSize,bg:getComputedStyle(d).backgroundColor}})()`);
  assert.ok(view.scroll<=width);assert.ok(view.x>=-1&&view.right<=width+1);matrix.push({name,...view});await b.screenshot(new URL(`legacy-${name}.png`,evidence));
 }
 const folder=new URL('browser-downloads/',evidence);mkdirSync(folder,{recursive:true});await b.call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:fileURLToPath(folder),eventsEnabled:true});
 await b.run('window.showSaveFilePicker=undefined');await openData(b);const count=b.downloads.length;await b.click('[data-dm-action=export]');const file=await awaitFile(b,folder,count);const restored=readImportBackup(readFileSync(file,'utf8')).data;
 assert.equal(restored.sp,58);assert.deepEqual(restored.keyDates,old.keyDates);assert.deepEqual(restored.skillProgress,old.skillProgress);assert.deepEqual(restored.skillTree.migration.legacySnapshot.tree,old.skillTree);
 writeFileSync(new URL('legacy-ui-matrix.json',evidence),JSON.stringify({matrix,nodes:restored.skillTree.nodes.length,custom:old.skillTree.nodes.length,history:Object.keys(old.skillProgress).length,sp:restored.sp,backup:fileURLToPath(file)},null,2));assert.deepEqual(b.exceptions,[]);
});

test('failed real host migration leaves persisted legacy intact and UI retry succeeds when storage recovers',{timeout:90000},async t=>{
 const b=await startChrome();t.after(()=>b.close());const old=oldState(),file=await appURL(t);
 await navigate(b,file,old,`window.__denyStateWrite=true;const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='studyCockpitData_v2'&&window.__denyStateWrite)throw new DOMException('Quota exceeded','QuotaExceededError');return set.call(this,k,v)};`,true);
 assert.equal(await b.run('MindStellarExperience.skillTree.isReady()'),false);
 assert.deepEqual(await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2"))'),old);assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),58);
 await b.run('window.__denyStateWrite=false');await openTree(b);await b.waitFor('MindStellarExperience.skillTree.isReady()');await b.waitFor('document.querySelectorAll("[data-skill-node]").length===9');
 const saved=await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2"))');assert.equal(saved.sp,58);assert.deepEqual(saved.skillTree.migration.legacySnapshot.tree,old.skillTree);assert.deepEqual(saved.skillProgress,old.skillProgress);assert.equal(saved.skillTree.version,1);
});

test('normal restore UI preserves anomalous current data before replacing with a valid legacy file',{timeout:120000},async t=>{
 const b=await startChrome();t.after(()=>b.close());const old=oldState(),broken={...old,skillTree:{version:1,unexpected:{retained:'合成未知内容'}}};
 await navigate(b,await appURL(t),broken,'',true);await openData(b);
 const targetPath=new URL('restore-target-synthetic.json',evidence);writeFileSync(targetPath,JSON.stringify(old));
 await b.click('[data-dm-action=import]');await selectFile(b,targetPath);await b.click('[data-dm-action=restore]');await b.click('[data-dm-action=confirm-restore]');
 await b.waitFor('!document.querySelector(".msdm-dialog")');await b.waitFor('MindStellarExperience.skillTree.isReady()');
 const guard=await b.run('JSON.parse(localStorage.getItem("mindstellar.data-management.before-restore.v1"))');assert.equal(guard.kind,'raw-protection');assert.deepEqual(guard.data.skillTree,broken.skillTree);assert.deepEqual(guard.data.keyDates,old.keyDates);assert.equal(guard.data.sp,58);
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),58);assert.deepEqual(await b.run('__mindstellarExperienceApi.getState().keyDates'),old.keyDates);
 await openData(b);assert.equal(await b.run('!!document.querySelector("[data-dm-action=guard-preview]")'),false);assert.match(await b.run('document.querySelector(".msdm").textContent'),/原始保护副本/);
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await b.run('document.querySelector("[data-dm-action=guard-export]").scrollIntoView({block:"center"})');await b.screenshot(new URL('raw-protection-narrow.png',evidence));
 await b.call('Page.reload');await b.waitFor('!!window.MindStellarExperience?.skillTree');await b.run('MindStellarExperience.skillTree.ready');await openTree(b);await b.waitFor('document.querySelectorAll("[data-skill-node]").length===9');assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),58);assert.deepEqual(b.exceptions,[]);
});
test('restore refuses a newer host commit after guard capture instead of overwriting unprotected data',{timeout:90000},async t=>{
 const b=await startChrome();t.after(()=>b.close());const current={...oldState(),keyDates:[],skillTree:createSkillTreeData()};
 const hook=`{let source;Object.defineProperty(window,'__mindstellarExperienceApi',{configurable:true,get:()=>source,set:api=>{source=api;const replace=api.replace;api.replace=async(...args)=>{await api.commit(s=>s.tasks.push({id:'late-synthetic-task',title:'合成并发任务'}));return replace(...args);};}});}`;
 await navigate(b,await appURL(t),current,hook);await openData(b);
 const targetPath=new URL('restore-concurrent-target.json',evidence);writeFileSync(targetPath,JSON.stringify({...current,sp:12,tasks:[]}));
 await b.click('[data-dm-action=import]');await selectFile(b,targetPath);await b.click('[data-dm-action=restore]');await b.click('[data-dm-action=confirm-restore]');
 await b.waitFor('!document.querySelector("[data-dm-action=confirm-restore]")');
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),58,'newer current state must not be overwritten');
 assert.ok(await b.run('__mindstellarExperienceApi.getState().tasks.some(t=>t.id==="late-synthetic-task")'));
 assert.match(await b.run('document.querySelector("[data-dm-import-status]")?.textContent||""'),/变化|修改/);
 const guard=await b.run('JSON.parse(localStorage.getItem("mindstellar.data-management.before-restore.v1"))');assert.equal(guard.data.sp,58);assert.equal(guard.data.tasks.length,1);
});