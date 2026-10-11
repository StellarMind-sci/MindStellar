import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
import runtime from '../scripts/page-settings-runtime.js';
import {normalizeSettings} from '../modules/settings-state.mjs';
const url=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;

test('unsaved advisor settings guard both section and page navigation',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('!!window.MindStellarExperience?.advisor');await b.run('window.MindStellarExperience.advisor.setPluginStatus("ai-advisor","installed")');
 await b.run('openSettings();selectSettingsSection("advisor");window.confirm=()=>false');await b.fill('[name=advisorName]','unsaved');
 await b.waitFor('getComputedStyle(document.querySelector(".settings-workspace-content")).transform==="none"');
 await b.run('document.querySelector("[data-as-action=apply]").scrollIntoView({block:"center"})');
 assert.deepEqual(await b.run('(()=>{const button=document.querySelector("[data-as-action=apply]"),r=button.getBoundingClientRect(),host=document.querySelector("#settings-advisor-panel").getBoundingClientRect();return {fixed:getComputedStyle(button.parentElement).position==="fixed",embedded:r.left>=host.left&&r.right<=host.right&&r.bottom<=host.bottom,hit:button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})()'),{fixed:false,embedded:true,hit:true});
 await b.run('selectSettingsSection("plugins")');assert.equal(await b.run('v1SettingsSection'),'advisor');
 await b.run('switchPage("report")');assert.equal(await b.run('document.querySelector(".page.active").id'),'page-settings');
 await b.run('window.confirm=()=>true;selectSettingsSection("plugins")');assert.equal(await b.run('v1SettingsSection'),'plugins');
 await b.run('window.MindStellarExperience.advisor.open()');await b.click('[data-advisor-action=settings]');await b.waitFor('document.querySelector("#ai-advisor-window").hidden');assert.equal(await b.run('v1SettingsSection'),'advisor');
 }finally{await b.close();}
});

test('legacy settings normalization does not erase installed advisor or skill-tree',()=>{
 const s=normalizeSettings({plugins:{'ai-advisor':{status:'installed',enabled:true,version:'1.0.0'},'skill-tree':{status:'installed',enabled:true,version:'1.0.0'}}});
 assert.equal(s.plugins['ai-advisor']?.enabled,true);assert.equal(s.plugins['skill-tree']?.enabled,true);
});

test('advisor plugin status survives navigation normalization and activates functionality',()=>{
 const installed=runtime.setPluginStatus(runtime.normalizeSettings(),'ai-advisor','installed');
 assert.equal(installed.plugins['ai-advisor']?.status,'installed');
 assert.equal(installed.plugins['ai-advisor'].enabled,true);
 const moved=runtime.movePage(installed,'report','hidden',0);
 assert.equal(moved.plugins['ai-advisor'].enabled,true);
 assert.equal(runtime.setPluginStatus(moved,'ai-advisor','not-installed').plugins['ai-advisor'].enabled,false);
});

test('fresh data has empty event dates and logs reside below tasks without horizontal overflow',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');
 assert.deepEqual(await b.run('state.keyDates'),[]);
 await b.run('switchPage("learning-clock")');
 assert.equal(await b.run('document.querySelector(".learning-log-card").parentElement.className'),'col-right');
 assert.ok(await b.run('(()=>{const b=document.querySelector(".task-add button").getBoundingClientRect(),i=document.querySelector(".task-add button svg").getBoundingClientRect();return Math.abs(b.left+b.width/2-i.left-i.width/2)<1&&Math.abs(b.top+b.height/2-i.top-i.height/2)<1})()'));
 await b.run('openGoalsModal()');assert.ok(await b.run('!document.querySelector("#goals-modal").textContent.includes("已属优秀")'));
 await b.run('closeModal("goals-modal");state.keyDates=[{label:"我的汇报",date:"2026-10-19"}];saveData()');
 await b.run('window.__beforeTestReload=true');await b.call('Page.reload');await b.waitFor('!window.__beforeTestReload&&document.readyState==="complete"&&typeof state!=="undefined"&&!!window.MindStellarExperience?.learning');
 assert.equal(await b.run('state.keyDates[0].label'),'我的汇报');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await b.run('switchPage("learning-clock")');assert.ok(await b.run('document.documentElement.scrollWidth<=document.documentElement.clientWidth'));
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});

test('real installation enables launcher and settings, and all uninstall flows require confirmation',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.advisor');
 await b.run('openSettings();selectSettingsSection("plugins")');await b.click('[aria-label="安装AI 顾问"]');
 await b.waitFor('!!document.getElementById("ai-advisor-launcher")');
 assert.equal(await b.run('document.querySelector("[data-settings-section=advisor]").hidden'),false);
 await b.click('[data-settings-section=advisor]');await b.waitFor('!!document.querySelector("[name=advisorName]")');
 await b.fill('[name=advisorName]','我的长期顾问');await b.click('[data-as-action=save-persona]');await b.waitFor('state.aiAdvisor.config.advisorName==="我的长期顾问"');
 await b.click('#ai-advisor-launcher');assert.equal(await b.run('document.getElementById("ai-advisor-window").hidden'),false);
 await b.run('document.getElementById("ai-advisor-window").hidden=true;selectSettingsSection("plugins")');await b.click('[aria-label="卸载AI 顾问"]');await b.waitFor('!!document.querySelector("[data-ai-uninstall=ai-advisor][open]")');
 await b.click('[data-ai-uninstall-action=cancel]');assert.equal(await b.run('state.settings.plugins["ai-advisor"].status'),'installed');
 await b.click('[aria-label="卸载AI 顾问"]');await b.click('[data-ai-uninstall-action=confirm]');await b.waitFor('state.settings.plugins["ai-advisor"].status==="not-installed"');
 assert.equal(await b.run('!!document.getElementById("ai-advisor-launcher")'),false);assert.equal(await b.run('state.aiAdvisor.config.advisorName'),'我的长期顾问');
 await b.click('[aria-label="安装AI 顾问"]');await b.waitFor('!!document.getElementById("ai-advisor-launcher")');assert.equal(await b.run('state.aiAdvisor.config.advisorName'),'我的长期顾问');
 for(const name of ['知识库','技能树']){await b.click('[aria-label="安装'+name+'"]');await b.waitFor('Array.from(document.querySelectorAll("[aria-label]")).some(e=>e.getAttribute("aria-label")==="卸载'+name+'")');await b.click('[aria-label="卸载'+name+'"]');await b.waitFor('!!document.querySelector("[data-ai-uninstall][open]")');await b.click('[data-ai-uninstall-action=cancel]');}
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});

test('native in-flight advisor persistence never overwrites a later manual change',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.advisor');
 await b.run('window.__mindstellarPrimaryStorage="sqlite";window.nativeDrafts=[];window.releaseNative=null;window.__mindstellarNativeStorage={saveState:async draft=>{window.nativeDrafts.push(structuredClone(draft));if(nativeDrafts.length===1)await new Promise(resolve=>window.releaseNative=resolve)}};window.conflictError="";window.commitResult=window.__mindstellarExperienceApi.commit(draft=>draft.sp=42).catch(error=>{window.conflictError=error.message});void 0;');
 await b.waitFor('!!window.releaseNative');await b.run('state.tasks.push({id:"manual-during-write",title:"写入时新增"});releaseNative();');await b.run('window.commitResult');
 assert.equal(await b.run('state.tasks.at(-1).title'),'写入时新增');assert.notEqual(await b.run('state.sp'),42);assert.match(await b.run('window.conflictError'),/修改|冲突/);assert.equal(await b.run('window.nativeDrafts.at(-1).tasks.at(-1).title'),'写入时新增');
 }finally{await b.close();}
});
test('native in-flight restore shares the write queue and cannot discard later manual records',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.advisor');
 await b.run('window.__mindstellarPrimaryStorage="sqlite";window.restoreDrafts=[];window.releaseRestore=null;window.restoredGuard="";window.stopCount=0;window.MindStellarExperience.advisor.stop=()=>window.stopCount++;window.__mindstellarNativeStorage={saveState:async draft=>restoreDrafts.push(structuredClone(draft)),repository:{replaceState:async draft=>{restoreDrafts.push(structuredClone(draft));await new Promise(resolve=>window.releaseRestore=resolve)}}};window.restoreResult=window.__mindstellarExperienceApi.replace({...structuredClone(state),sp:99}).catch(error=>window.restoredGuard=error.message);void 0;');
 await b.waitFor('!!window.releaseRestore');await b.run('state.tasks.push({id:"during-restore",title:"恢复期间新增"});releaseRestore();');await b.run('window.restoreResult');
 assert.equal(await b.run('state.tasks.at(-1).title'),'恢复期间新增');assert.notEqual(await b.run('state.sp'),99);assert.match(await b.run('restoredGuard'),/修改|冲突/);assert.equal(await b.run('restoreDrafts.at(-1).tasks.at(-1).title'),'恢复期间新增');assert.equal(await b.run('stopCount'),1);
 }finally{await b.close();}
});
test('successful health and timetable writes emit configured advisor events, failed persistence does not',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.advisor');
 await b.run('window.observedAdvisorEvents=[];window.MindStellarExperience.advisor.notifyEvent=event=>observedAdvisorEvents.push(event);');
 await b.run('window.__mindstellarExperienceApi.commit(draft=>draft.sleepRecords.push({id:"event-sleep",date:todayStr(),bedAt:"2026-10-06T23:00",wakeAt:"2026-10-07T07:00"}));');assert.ok(await b.run('observedAdvisorEvents.some(e=>e.type==="health.recorded")'));
 await b.run('window.__mindstellarExperienceApi.commit(draft=>draft.timetable.selectedWeek=2);');assert.ok(await b.run('observedAdvisorEvents.some(e=>e.type==="timetable.changed")'));
 await b.run('window.observedAdvisorEvents=[];window.__mindstellarPageBridge.save=()=>{throw new Error("fixture-save-failed")};window.__mindstellarExperienceApi.commit(draft=>draft.exerciseRecords.push({id:"not-saved",date:todayStr()})).catch(()=>{});');assert.deepEqual(await b.run('observedAdvisorEvents'),[]);
 }finally{await b.close();}
});
test('formal timetable editor emits a change event after its real plan save',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('!!window.MindStellarExperience?.advisor&&!!document.querySelector("[data-v2-action=title-manage]")');await b.run('window.observedAdvisorEvents=[];window.MindStellarExperience.advisor.notifyEvent=event=>observedAdvisorEvents.push(event);');
 await b.click('[data-v2-action=title-manage]');await b.click('[data-v2-action=new-plan]');await b.fill('[name=plan-name]','事件监听测试时间表');await b.click('[data-v2-action=save-plan]');await b.waitFor('state.timetable.plans.some(p=>p.name==="事件监听测试时间表")');assert.ok(await b.run('observedAdvisorEvents.some(e=>e.type==="timetable.changed")'));
 }finally{await b.close();}
});

test('cancelling during native persistence cannot publish a late model proposal',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('!!window.MindStellarExperience?.advisor');
 await b.run('window.MindStellarExperience.advisor.setPluginStatus("ai-advisor","installed")');
 await b.run('state.aiAdvisor.config.model="fixture";window.__mindstellarAdvisorNative={request:async({action})=>action==="chat"?{text:"待确认",toolCalls:[{id:"cancel-during-native",name:"task_create",arguments:{title:"不能出现的任务"}}]}:{results:[]}};window.__mindstellarPrimaryStorage="sqlite";window.nativeDrafts=[];window.releaseNative=null;window.sendError="";window.__mindstellarNativeStorage={saveState:async draft=>{nativeDrafts.push(structuredClone(draft));if(nativeDrafts.length===2)await new Promise(resolve=>window.releaseNative=resolve)}};window.sendResult=window.MindStellarExperience.advisor.send("创建一个学习任务").catch(error=>window.sendError=error.name);void 0;');
 await b.waitFor('!!window.releaseNative');await b.run('window.MindStellarExperience.advisor.stop();releaseNative();');await b.run('window.sendResult');
 assert.equal(await b.run('sendError'),'AbortError');
 assert.equal(await b.run('state.aiAdvisor.proposals.filter(p=>p.status==="pending").length'),0);
 assert.equal(await b.run('state.aiAdvisor.messages.filter(m=>m.role==="assistant").length'),0);
 assert.equal(await b.run('nativeDrafts.at(-1).aiAdvisor.proposals.filter(p=>p.status==="pending").length'),0);
 assert.equal(await b.run('state.tasks.length'),0);
 }finally{await b.close();}
});
