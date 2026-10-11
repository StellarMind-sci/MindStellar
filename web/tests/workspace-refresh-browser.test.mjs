import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
const url=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
test('integrated health, reports and data settings work at desktop and phone widths',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');
 await b.run(`state.tasks=[{id:'qa-task',title:'图论与算法练习',subject:'数学',completed:false}];state.sessions=[];state.sleepRecords=[];state.exerciseRecords=[];for(let i=0;i<7;i++){const d=new Date(todayStr()+'T12:00:00');d.setDate(d.getDate()-i);const date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');state.sessions.push({id:'qa-'+i,taskId:'qa-task',mode:'focus30',startAt:date+'T09:00:00',durationSec:(30+i*10)*60,focus:4,log:'复习重点，完成练习并整理错题。'});state.sleepRecords.push({id:'sleep-'+i,date,bedtime:'23:00',wakeup:'07:00',durationHr:7+i%3/2,quality:'good'});}saveData();openTemporaryFunction('health');`);
 await b.click('[data-hx-action=add-exercise]');await b.fill('[name=type]','晨间散步');await b.click('[data-hx-form] button[type=submit]');
 await b.waitFor('!document.querySelector("[data-hx-dialog]").open');
 assert.equal(await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2")).exerciseRecords[0].type'),'晨间散步');
 const shot=async name=>{if(process.env.EXPERIENCE_SCREENSHOTS)await b.screenshot(new URL('../../tmp/'+name+'.png',import.meta.url));};
 await shot('workspace-health-desktop');
 await b.run('switchPage("report");document.getElementById("report-period").value="week";renderReport();window.scrollTo(0,0)');await shot('workspace-report-desktop');
 await b.click('#report-ai-action');await b.waitFor('!!document.querySelector(".rx-ai[open]")');
 assert.ok(await b.run('(()=>{const r=document.querySelector(".rx-ai").getBoundingClientRect();return Math.abs(r.left+r.width/2-document.documentElement.clientWidth/2)<5})()'));
 await shot('workspace-report-ai');await b.run('document.querySelector(".rx-ai").close();openSettings();selectSettingsSection("data")');
 await b.waitFor('!!document.querySelector("[data-dm-auto]")');await b.click('[data-dm-auto]');
 await b.waitFor('JSON.parse(localStorage.getItem("mindstellar.data-management.auto.v1"))?.snapshots.length===1');
 await shot('workspace-data-desktop');
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 for(const page of ['health','report','learning-clock','events']){
  await b.run('openTemporaryFunction('+JSON.stringify(page)+');window.scrollTo(0,0)');
  assert.ok(await b.run('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),page+' must not overflow horizontally');
  await shot('workspace-'+page+'-mobile');
 }
 await b.run('openSettings();selectSettingsSection("data");window.scrollTo(0,0)');await shot('workspace-data-mobile');
 assert.ok(await b.run('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),'data settings must not overflow');
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
test('experience writes reject failed persistence without replacing live data',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');
 await b.run('window.beforeWrite=structuredClone(state);window.originalSave=window.__mindstellarPageBridge.save;window.__mindstellarPageBridge.save=()=>{throw new Error("quota")};window.writeError="";');
 await b.run('(async()=>{try{await window.__mindstellarExperienceApi.replace({...state,sp:999})}catch(e){window.writeError=e.message}})()');
 assert.equal(await b.run('window.writeError'),'quota');assert.ok(await b.run('JSON.stringify(state)===JSON.stringify(window.beforeWrite)'));
 await b.run('window.__mindstellarPageBridge.save=window.originalSave;window.__mindstellarPrimaryStorage="sqlite";window.__mindstellarNativeStorage={saveState:async()=>{throw new Error("SQLite failed")},repository:{replaceState:async()=>{throw new Error("SQLite failed")}}};');
 for(const action of ['commit(draft=>{draft.sp=777})','replace({...state,sp:888})']){
  await b.run('(async()=>{window.writeError="";try{await window.__mindstellarExperienceApi.'+action+'}catch(e){window.writeError=e.message}})()');
  assert.equal(await b.run('window.writeError'),'SQLite failed');assert.ok(await b.run('JSON.stringify(state)===JSON.stringify(window.beforeWrite)'));
 }
 await b.run('window.__mindstellarPrimaryStorage="web";window.originalRender=renderAll;renderAll=()=>{throw new Error("render failure")};');
 const restored=await b.run('(async()=>await window.__mindstellarExperienceApi.replace({...state,sp:42}))()');
 assert.match(restored.warning,/已恢复|已保存/);assert.equal(await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2")).sp'),42);
 await b.run('renderAll=window.originalRender');
 }finally{await b.close();}
});
test('native log save hands the PNG to system file sharing instead of browser download',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');
 await b.run('window.__mindstellarPrimaryStorage="sqlite";window.__mindstellarNativeStorage={shareTimetableFile:async value=>{window.nativeLogFile=value}};switchPage("learning-clock")');
 await b.click('#log-save');await b.waitFor('!!window.nativeLogFile');
 assert.equal(await b.run('window.nativeLogFile.type'),'image/png');assert.ok(await b.run('window.nativeLogFile.data.startsWith("iVBORw0KGgo")'));
 assert.equal(b.downloads.length,0);
 }finally{await b.close();}
});
test('settings function panels use one live set of controls and preserve added events',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');
 await b.run('openSettings();selectSettingsFunction("events")');
 assert.equal(await b.run('document.querySelectorAll("#event-title").length'),1);
 assert.ok(await b.run('!!document.querySelector("[data-live-function=events] #event-title")'));
 await b.fill('#event-title','项目阶段汇报');await b.fill('#event-date','2026-10-15');await b.click('.events-add button');
 assert.ok(await b.run('document.querySelector("#events-list").textContent.includes("项目阶段汇报")'));
 await b.run('selectSettingsFunction("health");selectSettingsFunction("events")');
 assert.equal(await b.run('document.querySelectorAll("#event-title").length'),1);
 await b.run('openTemporaryFunction("events")');
 assert.ok(await b.run('!!document.querySelector("#page-events.active #event-title")'));
 assert.equal(await b.run('JSON.parse(localStorage.getItem("studyCockpitData_v2")).events[0].title'),'项目阶段汇报');
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});

test('report image can be copied from local runtime with network blocked',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');await b.run('switchPage("report");window.ClipboardItem=class{constructor(data){this.data=data}};Object.defineProperty(navigator,"clipboard",{configurable:true,value:{write:async items=>{const blob=items[0].data["image/png"];window.reportImage={type:blob.type,size:blob.size,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()).slice(0,8))}}}})');
 await b.run('exportReportPNG()');
 assert.ok(await b.run('window.reportImage?.size>1000'));
 assert.deepEqual(await b.run('window.reportImage.bytes'),[137,80,78,71,13,10,26,10]);
 }finally{await b.close();}
});
