import test from 'node:test';import assert from 'node:assert/strict';
import {initializeReminders} from '../modules/reminders-runtime.mjs';
const now=new Date('2026-10-14T09:00:00').getTime();
function fixture(fail=false){let state={reminders:{lastTick:now-60000,rules:[{id:'r',title:'Test',source:{type:'custom'},kind:'time',date:'2026-10-14',time:'09:00',triggers:[{anchor:'start',offsetMinutes:0}],repeat:{frequency:'once'}}]}};let delivered=[];return {get state(){return state},get delivered(){return delivered},api:{getState:()=>state,commit:async f=>{const d=structuredClone(state);f(d);if(fail)throw Error('disk full');state=d},deliver:items=>delivered.push(...items),clock:()=>now,autoStart:false,locks:{request:async(n,o,fn)=>fn({name:n})}}};}
test('failed persistence never delivers or falsely claims history',async()=>{const f=fixture(true),r=initializeReminders(f.api);await r.tick(now);assert.equal(f.delivered.length,0);assert.equal(f.state.reminders.history,undefined);r.dispose();});
test('serialized scheduler claims are persisted before delivery',async()=>{const f=fixture(),r=initializeReminders(f.api);await r.tick(now);await r.tick(now);assert.equal(f.delivered.length,1);assert.equal(f.state.reminders.history.length,1);r.dispose();});
test('unavailable browser lock does not emit',async()=>{const f=fixture();f.api.locks={request:async(n,o,fn)=>fn(null)};const r=initializeReminders(f.api);await r.tick(now);assert.equal(f.delivered.length,0);r.dispose();});

test('events arriving during pending tick are queued',async()=>{const f=fixture();f.state.reminders.rules.push({id:'event',title:'Finished',source:{type:'custom'},kind:'condition',conditions:[{metric:'timer-ended'}],dailyLimit:10});const commit=f.api.commit;let release;let first=true;f.api.commit=async fn=>{if(first){first=false;await new Promise(resolve=>release=resolve);}return commit(fn);};const r=initializeReminders(f.api);const pending=r.tick(now);await new Promise(resolve=>setImmediate(resolve));const event=r.notifyEvent('timer-ended',{id:'session-1'});release();await pending;await event;assert.equal(f.delivered.filter(x=>x.ruleId==='event').length,1);r.dispose();});

test('system notification stays silent and web tone handles sound without requesting permission',async()=>{
 const originalNotification=globalThis.Notification,originalAudio=globalThis.AudioContext;
 let tones=0,requests=0;const notifications=[];
 globalThis.AudioContext=class {constructor(){tones++;this.destination={};this.currentTime=0;}createOscillator(){return {connect(){},frequency:{},start(){},stop(){}};}createGain(){return {connect(){},gain:{}};}close(){}};
 globalThis.Notification=class {static permission='granted';static requestPermission(){requests++;}constructor(title,options){notifications.push(options);}};
 try {
  const f=fixture();delete f.api.deliver;f.state.reminders.rules[0].presentation={banner:false};
  const r=initializeReminders(f.api);await r.tick(now);r.dispose();
  assert.equal(notifications.length,1);assert.equal(notifications[0].silent,true);assert.equal(tones,1);
  globalThis.Notification.permission='denied';
  const denied=fixture();delete denied.api.deliver;denied.state.reminders.rules[0].presentation={banner:false};
  const r2=initializeReminders(denied.api);await r2.tick(now);r2.dispose();
  assert.equal(tones,2);assert.equal(requests,0);
 } finally {globalThis.Notification=originalNotification;globalThis.AudioContext=originalAudio;}
});

test('source completion draft runs inside transaction after storage sync and preserves newer tasks',async()=>{
 const f=fixture();f.state.tasks=[{id:'t',completed:false}];f.state.reminders.history=[{id:'h',ruleId:'r',source:{type:'task',id:'t'},status:'delivered'}];
 const order=[];f.api.syncFromStorage=async()=>{order.push('sync');f.state.tasks.push({id:'newer'});};
 f.api.completeSourceDraft=(draft,ref)=>{order.push('draft');assert.notEqual(draft,f.state);assert.equal(draft.tasks.length,2);draft.reward=10;draft.tasks.find(x=>x.id===ref.id).completed=true;};
 f.api.completeSource=()=>{throw Error('legacy callback must not run');};
 const r=initializeReminders(f.api);await r.action('h','complete');r.dispose();
 assert.deepEqual(order,['sync','draft']);assert.equal(f.state.tasks.length,2);assert.equal(f.state.reward,10);assert.equal(f.state.tasks[0].completed,true);assert.equal(f.state.reminders.history[0].status,'handled');
});
test('legacy completion callback runs under lock after storage sync',async()=>{
 const f=fixture();f.state.tasks=[{id:'t'}];f.state.reminders.history=[{id:'h',source:{type:'task',id:'t'},status:'delivered'}];let locked=false;const order=[];
 f.api.locks={request:async(n,o,fn)=>{locked=true;try{return await fn({name:n});}finally{locked=false;}}};
 f.api.syncFromStorage=async()=>{assert.equal(locked,true);order.push('sync');};
 f.api.completeSource=async()=>{assert.equal(locked,true);order.push('legacy');};
 const r=initializeReminders(f.api);await r.action('h','complete');r.dispose();assert.deepEqual(order,['sync','legacy']);assert.equal(f.state.tasks[0].completed,true);
});

test('internal completion action refreshes source UI after successful persistence only',async()=>{
 for(const fail of [false,true]){
  const f=fixture(fail);f.state.tasks=[{id:'t'}];f.state.reminders.history=[{id:'h',source:{type:'task',id:'t'},status:'delivered'}];let refreshed=0;
  f.api.refresh=()=>{assert.equal(f.state.tasks[0].completed,true);assert.equal(f.state.reminders.history[0].status,'handled');refreshed++;};
  const r=initializeReminders(f.api);
  if(fail)await assert.rejects(r.action('h','complete'),/disk full/);else await r.action('h','complete');
  assert.equal(refreshed,fail?0:1);r.dispose();
 }
});

test('save current-minute rule immediately delivers once without manual tick',async()=>{const f=fixture();f.state.reminders.rules=[];const r=initializeReminders(f.api);await r.saveRule({id:'new',title:'Now',source:{type:'custom'},kind:'time',date:'2026-10-14',time:'09:00',createdAt:now,triggers:[{anchor:'start',offsetMinutes:0}]});assert.equal(f.delivered.length,1);r.dispose();});

test('automatic interval dispatches and visibility resume catches missed time once',async()=>{
 const originalWindow=globalThis.window,originalDocument=globalThis.document,originalInterval=globalThis.setInterval;
 const events=new Map();globalThis.window={addEventListener:(k,f)=>events.set(k,f),removeEventListener(){}};
 globalThis.document={visibilityState:'visible',addEventListener:(k,f)=>events.set(k,f),removeEventListener(){},querySelector(){return null;}};
 const timers=[];globalThis.setInterval=(fn,delay)=>{assert.equal(delay,1000);const id=originalInterval(fn,5);timers.push(id);return id;};
 const f=fixture();let commits=0;const commit=f.api.commit;f.api.commit=async fn=>{commits++;return commit(fn);};let time=now-1000;f.api.clock=()=>time;f.api.autoStart=true;let runtime;
 try {runtime=initializeReminders(f.api);await new Promise(r=>setTimeout(r,15));assert.equal(f.delivered.length,0);assert.equal(commits,1);time=now+1000;await new Promise(r=>setTimeout(r,40));assert.equal(f.delivered.length,1);assert.equal(commits,2);time=now+3600000;events.get('visibilitychange')();await new Promise(r=>setTimeout(r,10));assert.equal(f.delivered.length,1);}finally{runtime?.dispose();timers.forEach(clearInterval);globalThis.window=originalWindow;globalThis.document=originalDocument;globalThis.setInterval=originalInterval;}
});

test('suspended audio does not block delivery queue, gesture resumes reusable context',async()=>{
 const old={window:globalThis.window,document:globalThis.document,AudioContext:globalThis.AudioContext};const handlers={};let starts=0,resumes=0,contexts=0;
 globalThis.window={addEventListener(){},removeEventListener(){}};globalThis.document={addEventListener:(k,f)=>handlers[k]=f,removeEventListener(){},querySelector(){return null;}};
 globalThis.AudioContext=class{constructor(){contexts++;this.state='suspended';this.currentTime=0;}async resume(){resumes++;this.state='running';}createOscillator(){return{connect(){},frequency:{},start(){starts++;},stop(){}};}createGain(){return{connect(){},gain:{}};}async close(){}};
 const f=fixture();delete f.api.deliver;f.api.autoStart=true;f.state.reminders.rules[0].presentation={banner:false,system:false,sound:true};const runtime=initializeReminders(f.api);
 try{await new Promise(r=>setTimeout(r,20));assert.equal(starts,0);assert.equal(resumes,0);await handlers.pointerdown({type:'pointerdown'});f.state.reminders.history=[];f.state.reminders.scheduleState={};f.state.reminders.lastTick=now-1;await runtime.tick(now);assert.equal(starts,1);assert.equal(resumes,1);assert.equal(contexts,1);}finally{runtime.dispose();Object.assign(globalThis,old);}
});
