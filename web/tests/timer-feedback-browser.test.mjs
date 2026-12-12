import test from 'node:test';
import assert from 'node:assert/strict';
import {startWebServer} from '../server/main.mjs';
import {startChrome} from './helpers/chrome-browser.mjs';

async function setup(t){let saved=null;const server=await startWebServer({port:0,knowledgeFilesystem:false,localDirectory:false,auth:{status:async()=>({status:'disconnected',accounts:[]}),close:async()=>{}},vault:{load:async()=>saved,save:async v=>{saved=structuredClone(v);}}});t.after(()=>server.close());const b=await startChrome();t.after(()=>b.close());await b.call('Network.setBlockedURLs',{urls:['https://*']});await b.call('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('mindstellar.onboarding.v1',JSON.stringify({version:1,status:'completed',step:'theme'}))"});await b.call('Page.navigate',{url:server.entryUrl});await b.waitFor('!!window.MindStellarExperience?.timer').catch(error=>{throw Error(error.message+' '+JSON.stringify(b.exceptions));});await b.click('[data-nav-page="learning-clock"]');await b.waitFor('!!document.querySelector("#page-learning-clock.active")');return b;}
async function pointer(b,selector){const p=await b.run(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center',behavior:'instant'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);await b.call('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});await b.call('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});}

test('custom study/rest are visible operable dialogs and flow is a peer tab with inline challenge',{timeout:120000},async t=>{
 const b=await setup(t);
 for(const [kind,minutes,mode] of [['study','42','custom'],['rest','7','break-custom']]){
  await pointer(b,`[data-study-kind="${kind}"]`);await pointer(b,'#btn-custom');
  assert.equal(await b.run('document.querySelector("#custom-duration-modal").checkVisibility()'),true);
  await b.fill('#custom-duration-input',minutes);await pointer(b,'#custom-duration-modal .btn-primary');await b.waitFor(`MindStellarExperience.timer.snapshot().mode===${JSON.stringify(mode)}`);
  assert.equal(await b.run('MindStellarExperience.timer.snapshot().remaining'),Number(minutes)*60);
 }
 assert.equal(await b.run('document.querySelectorAll(".study-kind-tabs button").length'),3);
 await pointer(b,'[data-study-kind="flow"]');
 const card='[data-plugin-id="flow-focus"]';
 await b.waitFor(`!!document.querySelector('${card} [data-action=install]')`);
 await b.click(card+' [data-action=install]');await b.waitFor(`!!document.querySelector('${card} [data-action=open]')`);
 await b.click(card+' [data-action=open]');
 assert.equal(await b.run('document.querySelector("#flow-config-dialog").checkVisibility()'),true);
 assert.equal(await b.run('document.querySelector("#flow-config-dialog").closest(".pomodoro")!==null'),true);
 await b.fill('#flow-threshold','60');await b.fill('#flow-stake','10');
 assert.match(await b.run('document.querySelector("[data-flow-quote]").textContent'),/收益/);
 await b.screenshot(new URL('../../tmp/feedback-flow-desktop.png',import.meta.url));
 await b.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await b.run('(()=>{const value=MindStellarAppearance.get();value.mode="dark";value.fontSize=20;localStorage.setItem("mindstellar.appearance.v1",JSON.stringify(value));window.dispatchEvent(new StorageEvent("storage",{key:"mindstellar.appearance.v1"}));document.querySelector("#flow-config-dialog").scrollIntoView({block:"center"});})()');
 await b.screenshot(new URL('../../tmp/feedback-flow-narrow-dark.png',import.meta.url));
 assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth+1'),true);
 await pointer(b,'[data-flow-cancel]');assert.equal(await b.run('document.querySelector("[data-study-kind=study]").getAttribute("aria-pressed")'),'true');
 assert.deepEqual(b.exceptions,[]);
});

test('disqualification keeps timer controls and finishes without optional log modal',{timeout:120000},async t=>{
 const b=await setup(t);
 await b.run(`(async()=>{const api=__mindstellarExperienceApi;MindStellarExperience.timer.dispose();await api.commit(d=>{d.sp=100;});window.feedbackClock=Date.now();window.feedbackStatus={active:true,ready:true,sessionId:null,events:[],current:{kind:'application',value:'code.exe',classification:'allow'},native:{connected:true,locked:false},extension:{connected:true}};const {initializeStudyTimer}=await import('./modules/study-timer-runtime.mjs');window.failLog=false;MindStellarExperience.timer=initializeStudyTimer(api,{...api.timerBridge,openLog(){if(failLog)throw Error('fixture-open-failure');api.timerBridge.openLog();}},{now:()=>feedbackClock,monitorFactory:({onStatus})=>{window.feedbackEmit=async target=>{feedbackStatus={...feedbackStatus,current:target};await onStatus(feedbackStatus);};return {start:async({sessionId})=>{feedbackStatus.sessionId=sessionId;return feedbackStatus;},poll:async()=>{await onStatus(feedbackStatus);return feedbackStatus;},rules:async()=>feedbackStatus,stop:async()=>{},dispose(){},presentation:async value=>{window.feedbackPresentation=value;}};}});MindStellarExperience.timer.toggleFlow();})()`);
 await pointer(b,'[data-flow-start]');await b.waitFor('!!MindStellarExperience.timer.snapshot().flow');
 await b.run(`feedbackClock+=1800000;MindStellarExperience.timer.tick();feedbackEmit({kind:'application',value:'game.exe',classification:'block',eventId:'blocked',enteredAt:feedbackClock})`);
 await b.run('feedbackClock+=16000;MindStellarExperience.timer.tick()');
 assert.equal(await b.run('MindStellarExperience.timer.snapshot().flow.disqualified'),true);
 assert.equal(await b.run('MindStellarExperience.timer.snapshot().running'),true);
 assert.equal(await b.run('document.querySelector("#pomo-stop").checkVisibility()'),true);
 await b.waitFor('window.feedbackPresentation?.phase==="ended"');
 await b.run(`(()=>{window.flowResetSave=__mindstellarPageBridge.save;window.flowSaveCount=0;__mindstellarPageBridge.save=()=>{if(__mindstellarExperienceApi.getState().sessions.length&&++flowSaveCount===2)throw Error('fixture reset failure');return flowResetSave();};})()`);
 await b.run('failLog=true;MindStellarExperience.timer.stop()');await b.waitFor('document.querySelector("#toast").textContent.includes("未能保存")');
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sessions.length'),1);
 assert.equal(await b.run('__mindstellarExperienceApi.getState().flowLedger.length'),1);
 const settledWallet=await b.run('__mindstellarExperienceApi.getState().sp');
 await b.run('__mindstellarPageBridge.save=flowResetSave;Promise.all([MindStellarExperience.timer.stop(),MindStellarExperience.timer.stop()])');await b.waitFor('MindStellarExperience.timer.snapshot().sourceId===null');
 assert.equal(await b.run('__mindstellarExperienceApi.getState().sp'),settledWallet);
 assert.equal(await b.run('!!document.querySelector("#pomo-resume-log")'),false);
 assert.equal(await b.run('!!document.querySelector("#log-modal.open")'),false);
 await b.click('[data-nav-page="report"]');await b.waitFor('document.querySelector("#page-report.active")');
 await b.run('Promise.all([MindStellarExperience.timer.stop(),MindStellarExperience.timer.stop()])');
 const result=await b.run('({sessions:__mindstellarExperienceApi.getState().sessions,ledger:__mindstellarExperienceApi.getState().flowLedger})');assert.equal(result.sessions.length,1);assert.equal(result.sessions[0].durationSec,1816);assert.equal(result.sessions[0].flow.qualified,false);assert.equal(result.ledger.length,1);assert.deepEqual(b.exceptions,[]);
});
