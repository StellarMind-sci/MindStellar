import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeReminders, validateRule, processReminders, actOnOccurrence } from '../modules/reminders-domain.mjs';
import { occurrencesBetween } from '../modules/reminders-schedule.mjs';
const at=s=>new Date(s).getTime();
const rule=(extra={})=>({id:'r',title:'Read',source:{type:'custom'},kind:'time',date:'2026-01-31',time:'09:00',triggers:[{anchor:'start',offsetMinutes:0}],repeat:{frequency:'monthly'},createdAt:at('2026-01-01T00:00:00'),...extra});
test('month recurrence skips invalid days, supports last day and count',()=>{const r=rule();assert.deepEqual(occurrencesBetween(r,{},at('2026-01-01'),at('2026-04-01')).map(x=>new Date(x.at).getMonth()),[0,2]);r.repeat={frequency:'monthly',invalidDay:'last',count:2};assert.equal(occurrencesBetween(r,{},at('2026-01-01'),at('2026-04-01')).length,2);});
test('source-relative multi triggers recalculate and completed source cancels',()=>{const r=rule({source:{type:'task',id:'t'},repeat:{frequency:'once'},triggers:[{anchor:'start',offsetMinutes:-10},{anchor:'start',offsetMinutes:0}]});const s={tasks:[{id:'t',deadline:'2026-02-01',deadlineTime:'10:00'}]};assert.equal(occurrencesBetween(r,s,at('2026-02-01'),at('2026-02-02')).length,2);s.tasks[0].completed=true;assert.equal(occurrencesBetween(r,s,0,at('2027-01-01')).length,0);});
test('history claims deduplicate across ticks and snoozes collide with planned occurrence',()=>{const now=at('2026-01-31T09:00:00'),s={reminders:normalizeReminders({rules:[rule({repeat:{frequency:'daily'}})],lastTick:now-60000})};assert.equal(processReminders(s,now).length,1);assert.equal(processReminders(s,now).length,0);actOnOccurrence(s,s.reminders.history[0].id,'snooze',now,1440);assert.equal(processReminders(s,now+86400000).length,1);});
test('condition false-to-true edge and daily budget survive reload',()=>{const now=at('2026-02-01T12:00:00'),r=rule({kind:'condition',conditions:[{metric:'learningMinutes',operator:'gte',value:30}],dailyLimit:1}),s={sessions:[],reminders:normalizeReminders({rules:[r],lastTick:now-60000})};assert.equal(processReminders(s,now).length,0);s.sessions=[{mode:'focus',startAt:new Date(now).toISOString(),durationMinutes:40}];assert.equal(processReminders(s,now+1000).length,1);assert.equal(processReminders(JSON.parse(JSON.stringify(s)),now+2000).length,0);});
test('invalid imported rule rejected without mutation',()=>{assert.throws(()=>validateRule(rule({time:'99:99'})));assert.throws(()=>validateRule(rule({repeat:{frequency:'daily',every:0}})));});

test('null backup section normalizes and hostile conditions are rejected',()=>{assert.equal(normalizeReminders(null).version,1);assert.throws(()=>validateRule(rule({kind:'condition',conditions:[{metric:'learningMinutes',operator:'lt',value:-5}]})));});
test('linked task completion event fires once after source completed',()=>{const now=at('2026-02-01T12:00:00'),s={tasks:[{id:'t',completed:true}],reminders:normalizeReminders({rules:[rule({source:{type:'task',id:'t'},kind:'condition',conditions:[{metric:'task-completed'}]})]})};assert.equal(processReminders(s,now,{name:'task-completed',detail:{id:'t'}}).length,1);assert.equal(processReminders(s,now+1,{name:'task-completed',detail:{id:'t'}}).length,0);});
test('quiet hours persist history and silent rules do not request delivery',()=>{const now=at('2026-01-31T09:00:00'),s={reminders:normalizeReminders({rules:[rule()],settings:{quietEnabled:true,quietStart:'08:00',quietEnd:'10:00'},lastTick:now-60000})};assert.equal(processReminders(s,now).length,0);assert.equal(s.reminders.history[0].status,'quiet');});
test('events and Gregorian important days use current source dates',()=>{for(const type of ['event','important-day']){const s={events:[{id:'s',date:'2026-02-02',startTime:'11:00',endTime:'12:00'}],keyDates:[{id:'s',label:'Birthday',date:'2020-02-02'}]};const r=rule({source:{type,id:'s'},repeat:{frequency:type==='event'?'once':'yearly'}});assert.equal(occurrencesBetween(r,s,at('2026-02-02T00:00:00'),at('2026-02-03T00:00:00')).length,1);}});
test('all/any thresholds and no-record checks operate on local learning and health',()=>{const now=at('2026-02-01T21:00:00'),s={goals:{dailyHours:1},sessions:[{mode:'break10',startAt:new Date(now).toISOString(),durationSec:600},{mode:'focus30',startAt:new Date(now).toISOString(),durationSec:1800}],tasks:[{completed:true,completedAt:new Date(now).toISOString()}],reminders:normalizeReminders({rules:[rule({kind:'condition',conditions:[{metric:'goalRatio',operator:'gte',value:50},{metric:'taskCount',operator:'gte',value:1}],match:'all'})]})};assert.equal(processReminders(s,now).length,1);});
import {createPlan} from '../modules/timetable-workspace.mjs';
import {zonedTimestamp} from '../modules/reminders-schedule.mjs';
test('normalized timetable respects active range weeks and skip exceptions',()=>{const p=createPlan({id:'p',startDate:'2026-10-12',endDate:'2026-11-01',weekCount:3,cards:[{id:'c',title:'Class',startTime:'09:00',endTime:'10:00',weekdays:[3],weekRule:{mode:'all'},exceptions:[{action:'skip',week:2}]}]});const s={timetable:{plans:[p]}},r=rule({source:{type:'timetable',planId:'p',id:'c'},createdAt:0});assert.equal(occurrencesBetween(r,s,at('2026-10-01'),at('2026-11-01')).length,2);p.active=false;assert.equal(occurrencesBetween(r,s,at('2026-10-01'),at('2026-11-01')).length,0);});
test('timetable start/end conditions fire from clock without external events; stale ones only historical',()=>{const now=at('2026-10-14T09:00:00'),p=createPlan({id:'p',startDate:'2026-10-12',weekCount:1,cards:[{id:'c',title:'Class',startTime:'09:00',endTime:'10:00',weekdays:[3]}]}),s={timetable:{plans:[p]},reminders:normalizeReminders({lastTick:now-60000,rules:[rule({source:{type:'timetable',id:'c',planId:'p'},kind:'condition',conditions:[{metric:'timetable-start'}]})]})};assert.equal(processReminders(s,now).length,1);assert.equal(processReminders(s,now+1000).length,0);});
test('IANA timezone wall clock respects DST',()=>{assert.equal(new Date(zonedTimestamp('2026-07-01','09:00','America/New_York')).toISOString(),'2026-07-01T13:00:00.000Z');assert.equal(new Date(zonedTimestamp('2026-01-01','09:00','America/New_York')).toISOString(),'2026-01-01T14:00:00.000Z');});

test('recurrences support weekday every-N and until inclusive; offset after midnight',()=>{const s={},start=at('2026-01-31T00:00:00'),end=at('2026-02-15T23:59:00');assert.equal(occurrencesBetween(rule({repeat:{frequency:'every-days',every:3,until:'2026-02-06'}}),s,start,end).length,3);assert.equal(occurrencesBetween(rule({repeat:{frequency:'weekdays',weekdays:[1]}}),s,start,end).length,2);assert.equal(occurrencesBetween(rule({repeat:{frequency:'every-weeks',every:2,weekdays:[6]}}),s,start,end).length,2);const r=rule({time:'23:55',repeat:{frequency:'once'},triggers:[{anchor:'start',offsetMinutes:10}]});assert.equal(new Date(occurrencesBetween(r,s,start,end)[0].at).getDate(),1);});
test('century-old Gregorian anniversary still repeats in current year',()=>{const s={keyDates:[{id:'d',date:'1900-10-14'}]};assert.equal(occurrencesBetween(rule({source:{type:'important-day',id:'d'},repeat:{frequency:'yearly'}}),s,at('2026-10-14T00:00:00'),at('2026-10-15T00:00:00')).length,1);});
test('imported malformed condition and source are rejected',()=>{assert.throws(()=>validateRule(rule({kind:'condition',conditions:[null]})));assert.throws(()=>validateRule(rule({date:''})));assert.throws(()=>validateRule(rule({repeat:{frequency:'weekdays',weekdays:[]}})));});
test('condition daily budget resets and clock boundary arms next day',()=>{const now=at('2026-02-01T21:00:00'),s={reminders:normalizeReminders({rules:[rule({kind:'condition',conditions:[{metric:'learningMinutes',operator:'lt',value:30,clock:'20:00'}]})]})};assert.equal(processReminders(s,now).length,1);assert.equal(processReminders(s,now+86400000).length,1);});

test('stale timetable only history; unfinished task recovers once; deleting source retains history',()=>{const now=at('2026-10-14T11:00:00'),p=createPlan({id:'p',startDate:'2026-10-12',weekCount:1,cards:[{id:'c',title:'Class',startTime:'09:00',endTime:'10:00',weekdays:[3]}]}),s={tasks:[{id:'t',deadline:'2026-10-14',deadlineTime:'09:00'}],timetable:{plans:[p]},reminders:normalizeReminders({lastTick:now-3*3600000,rules:[rule({id:'c',source:{type:'timetable',id:'c',planId:'p'}}),rule({id:'t',source:{type:'task',id:'t'},repeat:{frequency:'once'}})]})};const delivered=processReminders(s,now);assert.equal(delivered.length,1);assert.equal(delivered[0].source.type,'task');assert.equal(s.reminders.history.find(x=>x.ruleId==='c').status,'missed');actOnOccurrence(s,delivered[0].id,'snooze',now,5);s.tasks=[];assert.equal(processReminders(s,now+300000).length,0);assert.equal(s.reminders.history.length,2);});
test('no learning and health conditions respect focus modes and record cutoff',()=>{const now=at('2026-10-14T21:00:00'),r=rule({kind:'condition',conditions:[{metric:'noLearning',value:3},{metric:'noHealth',value:3,health:'sleep'}],match:'all'}),s={sessions:[{startAt:'2026-10-14T10:00:00',durationSec:600,mode:'break10'}],sleepRecords:[{date:'2026-10-10'}],reminders:normalizeReminders({rules:[r]})};assert.equal(processReminders(s,now).length,1);s.sleepRecords.push({date:'2026-10-14'});assert.equal(processReminders(s,now+60000).length,0);});
test('condition repeat interval has daily ceiling and completion writes source',()=>{const now=at('2026-10-14T12:00:00'),r=rule({kind:'condition',repeatMinutes:5,dailyLimit:2,conditions:[{metric:'learningMinutes',operator:'lt',value:30}]}),s={reminders:normalizeReminders({rules:[r]})};assert.equal(processReminders(s,now).length,1);assert.equal(processReminders(s,now+240000).length,0);assert.equal(processReminders(s,now+300000).length,1);assert.equal(processReminders(s,now+600000).length,0);s.tasks=[{id:'t'}];s.reminders.history.push({id:'h',source:{type:'task',id:'t'}});actOnOccurrence(s,'h','complete',now);assert.equal(s.tasks[0].completed,true);});

test('repeat count starts with occurrences after reminder creation, not historical birthday',()=>{const s={keyDates:[{id:'d',date:'1900-10-14'}]},r=rule({source:{type:'important-day',id:'d'},repeat:{frequency:'yearly',count:1},createdAt:at('2026-10-01T00:00:00')});assert.equal(occurrencesBetween(r,s,at('2026-10-01T00:00:00'),at('2027-10-15T00:00:00')).length,1);});

test('custom end triggers use optional end clock and legacy start fallback',()=>{
 const r=rule({endTime:'11:00',repeat:{frequency:'once'},triggers:[{anchor:'end',offsetMinutes:10}]});
 const hits=occurrencesBetween(r,{},at('2026-01-31T00:00:00'),at('2026-02-01T00:00:00'));
 assert.equal(hits[0].at,at('2026-01-31T11:10:00'));
 delete r.endTime;
 assert.equal(occurrencesBetween(r,{},at('2026-01-31T00:00:00'),at('2026-02-01T00:00:00'))[0].at,at('2026-01-31T09:10:00'));
});
test('custom end clock must be valid and later than explicit start',()=>{
 for(const endTime of ['09:00','08:59','25:00'])assert.throws(()=>validateRule(rule({endTime})));
 assert.throws(()=>validateRule(rule({time:'',endTime:'11:00'})));
 assert.equal(validateRule(rule({endTime:'11:00'})).endTime,'11:00');
 assert.equal(validateRule(rule({endTime:''})).endTime,'');
});
test('default delivery requests banner and system sound without speech',()=>{
 const s=normalizeReminders().settings;assert.equal(s.banner,true);assert.equal(s.system,true);assert.equal(s.sound,true);assert.equal(s.speech,false);
});

test('mixed any condition keeps edge semantics until a matching event actually arrives',()=>{
 const now=at('2026-10-14T12:00:00'),s={reminders:normalizeReminders({rules:[rule({kind:'condition',match:'any',dailyLimit:10,repeatMinutes:0,conditions:[{metric:'learningMinutes',operator:'lt',value:30},{metric:'timer-ended'}]})]})};
 assert.deepEqual([0,30000,60000].map(delta=>processReminders(s,now+delta).length),[1,0,0]);
 assert.equal(processReminders(s,now+90000,{name:'timer-ended'}).length,1);
 assert.equal(processReminders(s,now+120000).length,0);
});
test('timetable occurrence count applies across all schedule dates',()=>{
 const p=createPlan({id:'p',startDate:'2026-10-12',weekCount:3,cards:[{id:'c',title:'Class',startTime:'09:00',endTime:'10:00',weekdays:[3]}]}),s={timetable:{plans:[p]}};
 const r=rule({source:{type:'timetable',planId:'p',id:'c'},createdAt:0,repeat:{frequency:'once',count:1}});
 assert.equal(occurrencesBetween(r,s,at('2026-10-12'),at('2026-11-02')).length,1);
 assert.equal(occurrencesBetween(r,s,at('2026-10-19'),at('2026-11-02')).length,0);
});

test('completing reminder history twice preserves the source original completion day',()=>{
 const completedAt='2026-10-13T12:00:00.000Z',s={tasks:[{id:'t',completed:true,completedAt}],reminders:normalizeReminders({history:[{id:'h',source:{type:'task',id:'t'},status:'handled'}]})};
 actOnOccurrence(s,'h','complete',at('2026-10-14T12:00:00Z'));assert.equal(s.tasks[0].completedAt,completedAt);
});
