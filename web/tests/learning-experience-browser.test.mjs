import test from 'node:test';
import assert from 'node:assert/strict';
import {startChrome} from './helpers/chrome-browser.mjs';
const url=new URL('../知星MindStellar-v1.0.html',import.meta.url).href;
test('focus presets drive a remaining-time ring that pauses and resets with the timer',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');
 await b.run('switchPage("learning-clock")');
 assert.equal(await b.run('document.getElementById("pomo-timer").textContent'),'30:00');
 for(const [mode,time] of [['focus60','60:00'],['break10','10:00'],['break20','20:00'],['focus30','30:00']]){
  await b.click('[data-study-kind='+ (mode.startsWith('break')?'rest':'study') +']');await b.click('[data-mode='+mode+']');assert.equal(await b.run('document.getElementById("pomo-timer").textContent'),time);
 }
 await b.run('(async()=>{voiceEnabled=false;await startPomo();pomoState.activeSince-=900000;tick();})()');
 assert.equal(await b.run('document.getElementById("pomo-timer").textContent'),'15:00');
 assert.equal(await b.run('Number(document.querySelector("[data-countdown-progress]").getAttribute("aria-valuenow"))'),50);
 await b.run('pausePomo()');const before=await b.run('document.querySelector("[data-countdown-arc]").style.strokeDashoffset');
 await b.run('tick()');assert.equal(await b.run('document.querySelector("[data-countdown-arc]").style.strokeDashoffset'),before);
 await b.run('resetPomo()');assert.equal(await b.run('Number(document.querySelector("[data-countdown-progress]").getAttribute("aria-valuenow"))'),100);
 assert.ok(await b.run('!!document.querySelector("#log-share svg")&&!!document.querySelector("#log-save svg")'));
 if(process.env.EXPERIENCE_SCREENSHOTS)await b.screenshot(new URL('../../tmp/learning-clock-desktop.png',import.meta.url));
 assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});

test('log save exports the current range and cancellation does not download',{timeout:60000},async()=>{
 const b=await startChrome();try{
 await b.call('Page.navigate',{url});await b.waitFor('document.readyState==="complete"&&!!window.MindStellarExperience?.learning');await b.run('switchPage("learning-clock");voiceEnabled=false;state.tasks=[{id:"t",title:"图论",subject:"数学"}];state.sessions=[{id:"now",mode:"focus25",startAt:todayStr()+"T09:00:00",durationSec:1800,taskId:"t",focus:4,log:"今天的日志"},{id:"old",mode:"focus50",startAt:"2020-01-01T09:00:00",durationSec:3000,focus:3,log:"旧日志"}];renderLogs();window.showSaveFilePicker=async(options)=>({createWritable:async()=>({write:async blob=>{window.savedLog={name:options.suggestedName,type:blob.type,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))}},close:async()=>{window.logClosed=true}})})');
 await b.click('#log-save');await b.waitFor('window.logClosed===true');
 assert.equal(await b.run('window.savedLog.type'),'image/png');
 assert.deepEqual(await b.run('window.savedLog.bytes.slice(0,8)'),[137,80,78,71,13,10,26,10]);
 await b.click('#log-share');await b.waitFor('document.querySelector("#learning-share-dialog")?.open');
 assert.ok(await b.run('document.querySelector("#learning-share-dialog").textContent.includes("1 条")'));
 await b.waitFor('document.querySelector(".log-export-preview img")?.naturalWidth===1000');
 assert.ok(await b.run('(()=>{const r=document.querySelector("#learning-share-dialog").getBoundingClientRect();return Math.abs(r.left+r.width/2-document.documentElement.clientWidth/2)<5})()'));
 if(process.env.EXPERIENCE_SCREENSHOTS)await b.screenshot(new URL('../../tmp/learning-log-share.png',import.meta.url));
 await b.click('[data-log-format=json]');
 await b.click('[data-log-action=save]');await b.waitFor('window.savedLog.type==="application/json"');
 const output=await b.run('JSON.parse(new TextDecoder().decode(Uint8Array.from(window.savedLog.bytes)))');
 assert.equal(output.sessions.length,1);assert.equal(output.sessions[0].id,'now');
 await b.run('window.showSaveFilePicker=async()=>{throw new DOMException("cancel","AbortError")}');
 await b.click('[data-log-action=save]');await b.waitFor('document.querySelector("[data-log-status]").textContent.includes("取消")');
 assert.equal(b.downloads.length,0);assert.deepEqual(b.exceptions,[]);
 }finally{await b.close();}
});
