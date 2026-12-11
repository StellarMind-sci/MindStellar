import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

// Real application DOM and persistence, deterministic clock and monitor transport.
// This is accounting/recovery evidence, not device observation evidence.
test('ended flow reconnects through recovery UI and settles its saved intervals exactly once', {timeout:60000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});
 await b.waitFor('!!window.MindStellarExperience?.timer');
 await b.run(`(async()=>{
 const api=__mindstellarExperienceApi,domain=await import('./modules/flow-domain.mjs'),study=await import('./modules/study-timer-domain.mjs');
 MindStellarExperience.timer.dispose();
 const start=Date.now()-40*60000,end=start+35*60000;
 const timer=study.createStudyTimer({mode:'free'});timer.sourceId='recovery-browser-fixture';study.startStudyTimer(timer,start);study.endStudyTimer(timer,end);
 let flow=domain.createFlow({id:timer.sourceId,stake:10,thresholdMinutes:30,now:start});
 await api.commit(d=>{d.sp=100;domain.reserveFlowDraft(d,flow,{sourceId:timer.sourceId,now:start});});
 flow=domain.transitionFlow(flow,{type:'disconnect',now:start+30*60000});flow=domain.transitionFlow(flow,{type:'end',now:end});timer.flow=flow;
 await api.commit(d=>{d.activeStudySession=timer;});
 const status={active:true,ready:true,events:[],current:{kind:'application',value:'code.exe',classification:'allow'},native:{connected:true,locked:false},extension:{connected:true}};
 const {initializeStudyTimer}=await import('./modules/study-timer-runtime.mjs');
 MindStellarExperience.timer=initializeStudyTimer(api,api.timerBridge,{now:()=>end+60000,monitorFactory:({onStatus})=>({status:()=>status,start:async()=>status,poll:async()=>{await onStatus(status);return status;},stop:async()=>{},rules:async()=>status,dispose(){}})});
 })()`);
 await b.waitFor('document.querySelector("#flow-recovery-dialog")?.open || document.querySelector("[data-recover=retry]")?.closest("dialog").open');
 await b.click('[data-recover="retry"]');
 await b.waitFor('__mindstellarExperienceApi.getState().sessions.some(s=>s.id==="recovery-browser-fixture")');
 const result=await b.run(`(()=>{const s=__mindstellarExperienceApi.getState();return {record:s.sessions.find(x=>x.id==='recovery-browser-fixture'),sp:s.sp,count:s.flowCount,ledger:s.flowLedger};})()`);
 assert.equal(result.record.flow.seconds,1800);assert.equal(result.record.durationSec,2100);
 assert.equal(result.count,1);assert.equal(result.sp,102);assert.equal(result.ledger.length,1);
 assert.deepEqual(b.exceptions,[]);
});

test('unknown-content decision stays available on return to study and does not accrue while pending', {timeout:60000},async t=>{
 const server=await startWebServer({port:0,knowledgeFilesystem:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>null,save:async()=>{}}});t.after(()=>server.close());
 const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.timer');
 await b.run(`(async()=>{
 const api=__mindstellarExperienceApi;MindStellarExperience.timer.dispose();await api.commit(d=>{d.sp=100;});
 window.fixtureClock=Date.now();window.fixtureStatus={active:true,ready:true,events:[],current:{kind:'application',value:'code.exe',classification:'allow'},native:{connected:true,locked:false},extension:{connected:true}};
 const {initializeStudyTimer}=await import('./modules/study-timer-runtime.mjs');
 MindStellarExperience.timer=initializeStudyTimer(api,api.timerBridge,{now:()=>fixtureClock,monitorFactory:({onStatus})=>{
 window.emitFixture=async target=>{fixtureStatus={...fixtureStatus,current:target};await onStatus(fixtureStatus);};
 return {status:()=>fixtureStatus,start:()=>new Promise(resolve=>{window.connectFixture=()=>resolve(fixtureStatus);}),poll:async()=>{await onStatus(fixtureStatus);return fixtureStatus;},stop:async()=>{},rules:async()=>fixtureStatus,dispose(){}};}}); 
 await MindStellarExperience.timer.setMode('free');MindStellarExperience.timer.toggleFlow();})()`);
 await b.fill('#flow-stake','10');await b.click('[data-flow-start]');await b.waitFor('!!window.connectFixture');
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),100);
 assert.equal(await b.run('!!MindStellarExperience.timer.snapshot().sourceId'),false);
 await b.run('connectFixture()');await b.waitFor('!!MindStellarExperience.timer.snapshot().flow');
 assert.equal(await b.run('__mindstellarExperienceApi.getState().flowLedger.length'),1);
 assert.ok(await b.run('__mindstellarExperienceApi.getState().sp < 100'));
 await b.run(`emitFixture({kind:'website',value:'https://unknown.test/lesson',classification:'grey'})`);
 await b.waitFor('document.querySelector("#flow-grey-dialog").open');
 await b.run(`emitFixture({kind:'website',value:location.origin+'/',classification:'allow'})`);
 assert.equal(await b.run('document.querySelector("#flow-grey-dialog").open'),true,'returning to host must not dismiss the unanswered decision');
 await b.run('fixtureClock+=60000;MindStellarExperience.timer.tick()');
 assert.equal(await b.run('MindStellarExperience.timer.snapshot().flow.monitor'),'grey');
 await b.click('[data-grey-class="allow"]');await b.waitFor('!document.querySelector("#flow-grey-dialog").open');
 await b.run(`emitFixture({kind:'website',value:'https://unknown.test/lesson',classification:'allow'})`);
 await b.run('fixtureClock+=1800000;MindStellarExperience.timer.tick();MindStellarExperience.timer.stop()');
 await b.waitFor('__mindstellarExperienceApi.getState().sessions.length===1');
 const record=await b.run('__mindstellarExperienceApi.getState().sessions[0]');
 assert.equal(record.durationSec,1860);assert.equal(record.flow.seconds,1800);assert.equal(record.flow.qualified,true);
 await b.run('switchPage("learning-clock");renderLogs()');
 await b.screenshot(new URL('../../tmp/flow-log-desktop.png',import.meta.url));
 await b.run('switchPage("report");document.querySelector("#report-period").value="day";document.querySelector("#report-anchor").value=__mindstellarExperienceApi.today();MindStellarExperience.report.render()');
 await b.waitFor('!!document.querySelector("[data-report-flow-span]")');
 await b.run('document.querySelector("[data-report-flow-span]").scrollIntoView({block:"center"})');
 await b.screenshot(new URL('../../tmp/flow-report-desktop.png',import.meta.url));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.run('(()=>{const value=MindStellarAppearance.get();value.mode="dark";value.fontSize=20;localStorage.setItem("mindstellar.appearance.v1",JSON.stringify(value));window.dispatchEvent(new StorageEvent("storage",{key:"mindstellar.appearance.v1"}));})()');
 await b.run('document.querySelector("[data-report-flow-span]").scrollIntoView({block:"center"})');
 await b.screenshot(new URL('../../tmp/flow-report-narrow-dark.png',import.meta.url));
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth+1'),true);
 assert.deepEqual(b.exceptions,[]);
});
