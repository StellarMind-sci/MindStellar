import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeReminders,processReminders,actOnOccurrence} from '../modules/reminders-domain.mjs';
import {initializeReminders} from '../modules/reminders-runtime.mjs';
import {validateReminderBackup} from '../modules/reminders-backup.mjs';
const now=new Date('2026-10-14T09:00:00').getTime();
const rule={id:'r',title:'Read',source:{type:'custom'},kind:'time',date:'2026-10-14',time:'09:00',createdAt:now-1000,triggers:[{anchor:'start',offsetMinutes:0}]};
test('default seven days and retention boundaries remove actual records',async()=>{
 const {getVisibleHistory,pruneHistory}=await import('../modules/reminders-history.mjs');
 assert.equal(normalizeReminders().settings.historyRetention,'7d');
 for(const [value,span] of [['3h',10800000],['1d',86400000],['7d',604800000],['1m',2592000000]]){
 const data=normalizeReminders({settings:{historyRetention:value},history:[{id:'old',at:now-span-1},{id:'edge',at:now-span},{id:'fresh',at:now}]});
 assert.deepEqual(getVisibleHistory(data,now).map(x=>x.id),['edge','fresh']);pruneHistory(data,now);assert.equal(data.history.length,2);
 }
});
test('none retains minimal claims and pending snoozes across reloads',()=>{
 let state={reminders:normalizeReminders({rules:[rule],settings:{historyRetention:'none'}})};
 const [item]=processReminders(state,now);assert.ok(item);assert.equal(state.reminders.history.length,0);
 actOnOccurrence(state,item.id,'snooze',now,5,item);
 state=JSON.parse(JSON.stringify(state));assert.equal(processReminders(state,now).length,0);
 assert.equal(processReminders(state,now+300000).length,1);assert.equal(state.reminders.history.length,0);
 assert.equal(processReminders(state,now+300000).length,0);assert.equal(state.reminders.pendingSnoozes.length,0);
 assert.ok(!JSON.stringify(state.reminders.scheduleState).includes('Read'));
});
test('none condition limits persist and reset next day',()=>{
 const state={reminders:normalizeReminders({rules:[{...rule,kind:'condition',conditions:[{metric:'timer-ended'}],dailyLimit:2}],settings:{historyRetention:'none'}})};
 const event={name:'timer-ended'};
 assert.equal(processReminders(state,now,event).length,1);assert.equal(processReminders(state,now,event).length,0);
 assert.equal(processReminders(state,now+1,event).length,1);assert.equal(processReminders(state,now+2,event).length,0);
 assert.equal(processReminders(state,now+86400000,event).length,1);
});
test('none runtime can view complete and snooze transient delivery',async()=>{
 let state={tasks:[{id:'t',deadline:'2026-10-14',deadlineTime:'09:00'}],reminders:normalizeReminders({rules:[{...rule,source:{type:'task',id:'t'}}],settings:{historyRetention:'none'}})};
 let opened,completions=0;
 const runtime=initializeReminders({getState:()=>state,commit:async fn=>{const draft=structuredClone(state);fn(draft);state=draft;},clock:()=>now,autoStart:false,allowUnlockedScheduler:true,deliver(){},openSource:s=>opened=s,completeSourceDraft:(s)=>{if(!s.tasks[0].completed){s.tasks[0].completed=true;completions++;}}});
 const [item]=await runtime.tick(now);assert.equal(state.reminders.history.length,0);await runtime.action(item.id,'view');assert.equal(opened.id,'t');await runtime.action(item.id,'complete');await runtime.action(item.id,'complete');assert.equal(completions,1);runtime.dispose();
});
test('backup accepts legacy and rejects malformed retention and operational state',()=>{
 const data={reminders:normalizeReminders({rules:[rule]})};assert.equal(validateReminderBackup(data),data);
 for(const patch of [r=>r.settings.historyRetention='bad',r=>r.scheduleState={r:{at:-1,ids:[]}},r=>r.pendingSnoozes=[{id:'x',ruleId:'r',until:'bad'}],r=>r.conditionState={r:{value:true,count:-1}}]){const copy=structuredClone(data);patch(copy.reminders);assert.throws(()=>validateReminderBackup(copy));}
});
test('forever retains old history; setting none cleans immediately and migrates legacy snooze',async()=>{
 const old=now-40*86400000;
 let state={reminders:normalizeReminders({rules:[rule],settings:{historyRetention:'forever'},history:[{id:'legacy',ruleId:'r',at:old,source:rule.source,status:'snoozed',snoozeUntil:now+300000}]})};
 const {getVisibleHistory}=await import('../modules/reminders-history.mjs');assert.equal(getVisibleHistory(state.reminders,now).length,1);
 const api={getState:()=>state,commit:async fn=>{const d=structuredClone(state);fn(d);state=d;},clock:()=>now,autoStart:false,allowUnlockedScheduler:true,deliver(){}};
 const runtime=initializeReminders(api);await runtime.saveSettings({historyRetention:'none'});assert.equal(state.reminders.history.length,0);assert.equal(state.reminders.pendingSnoozes.length,1);
 assert.equal((await runtime.tick(now+300000)).some(x=>x.id.includes(':snooze:')),true);assert.equal(state.reminders.pendingSnoozes.length,0);runtime.dispose();
});
test('two tabs and reopened runtime claim none occurrence only once',async()=>{
 let storage={reminders:normalizeReminders({rules:[rule],settings:{historyRetention:'none'}})},queue=Promise.resolve(),delivered=0;
 const locks={request:(name,options,fn)=>{const result=queue.then(()=>fn({name}));queue=result.catch(()=>{});return result;}};
 const tab=()=>{let state=structuredClone(storage);return initializeReminders({getState:()=>state,syncFromStorage:async()=>state=structuredClone(storage),commit:async fn=>{const draft=structuredClone(state);fn(draft);storage=structuredClone(draft);state=draft;},clock:()=>now,autoStart:false,locks,deliver:items=>delivered+=items.length});};
 const a=tab(),b=tab();await Promise.all([a.tick(now),b.tick(now)]);a.dispose();b.dispose();const c=tab();await c.tick(now);c.dispose();assert.equal(delivered,1);assert.equal(storage.reminders.history.length,0);
});
test('pruning existing daily condition records preserves consumed daily budget',()=>{
 const conditionRule={...rule,kind:'condition',conditions:[{metric:'timer-ended'}],dailyLimit:1};
 const state={reminders:normalizeReminders({rules:[conditionRule],settings:{historyRetention:'none'},history:[{id:'past',ruleId:'r',at:now-1000,status:'delivered',source:rule.source}]})};
 assert.equal(processReminders(state,now,{name:'timer-ended'}).length,0);assert.equal(state.reminders.history.length,0);
});
test('none runtime snooze commits pending work and remains actionable after reload',async()=>{
 let state={reminders:normalizeReminders({rules:[rule],settings:{historyRetention:'none'}})},time=now;
 const api={getState:()=>state,commit:async fn=>{const d=structuredClone(state);fn(d);state=d;},clock:()=>time,autoStart:false,allowUnlockedScheduler:true,deliver(){}};
 let runtime=initializeReminders(api);const [item]=await runtime.tick(now);await runtime.action(item.id,'snooze',5);runtime.dispose();
 assert.equal(state.reminders.history.length,0);assert.equal(state.reminders.pendingSnoozes.length,1);assert.deepEqual(validateReminderBackup(JSON.parse(JSON.stringify(state))),state);
 runtime=initializeReminders(api);time+=300000;const [next]=await runtime.tick(time);assert.ok(next.id.includes(':snooze:'));assert.equal(state.reminders.pendingSnoozes.length,0);await runtime.action(next.id,'skip');runtime.dispose();
});
