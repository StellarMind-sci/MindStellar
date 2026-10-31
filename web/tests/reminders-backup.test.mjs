import test from 'node:test';import assert from 'node:assert/strict';
import {validateReminderBackup} from '../modules/reminders-backup.mjs';
import {readImportBackup} from '../modules/timetable-importers.mjs';
const backup=()=>({version:2,goals:{dailyHours:4,dailyTasks:3},tasks:[{id:'t',title:'Task',deadline:'2026-10-15',deadlineTime:'09:15'}],events:[{id:'e',title:'Event',date:'2026-10-16',startTime:'10:00',endTime:'11:00'}],sessions:[],keyDates:[{id:'d',label:'Birthday',date:'2000-02-29'}],reminders:{version:1,rules:[{id:'r',title:'Task reminder',source:{type:'task',id:'t'},kind:'time',triggers:[{anchor:'start',offsetMinutes:-5}],repeat:{frequency:'once'}}],history:[{id:'h',ruleId:'r',at:1000,title:'Task reminder',source:{type:'task',id:'t'},status:'snoozed',snoozeUntil:2000,recordedAt:1000}],settings:{defaultTime:'09:00',banner:true},conditionState:{},lastTick:1000}});
test('full reminder backup roundtrip retains clocks rules history and Gregorian days',()=>{const data=backup();assert.deepEqual(validateReminderBackup(data),data);assert.deepEqual(readImportBackup(JSON.stringify(data)).data,data);});
test('strict validator rejects malformed reminders and clocks atomically',()=>{for(const patch of [d=>d.reminders.version=99,d=>d.reminders.rules={},d=>d.reminders.rules[0].id='__proto__',d=>d.reminders.rules[0].triggers[0].offsetMinutes='NaN',d=>d.reminders.history[0].at='tomorrow',d=>d.reminders.settings.defaultTime='25:00',d=>d.reminders.conditionState=[],d=>d.tasks[0].deadlineTime='99:30']){const d=backup();patch(d);const before=JSON.stringify(d);assert.throws(()=>validateReminderBackup(d));assert.equal(JSON.stringify(d),before);}});
test('legacy backup without reminder section remains accepted',()=>{const d=backup();delete d.reminders;delete d.keyDates[0].id;delete d.tasks[0].deadlineTime;assert.equal(validateReminderBackup(d),d);});

test('full backup importer rejects reminder corruption before replacing state',()=>{for(const patch of [d=>d.reminders.rules[0].id='constructor',d=>d.reminders.settings.quietStart='broken',d=>d.events[0].endTime='25:00']){const d=backup();patch(d);assert.throws(()=>readImportBackup(JSON.stringify(d)));}});

test('custom end clock survives full backup roundtrip and invalid end rejects import',()=>{
 const d=backup();d.reminders.rules[0]={id:'custom',title:'Study',source:{type:'custom'},kind:'time',date:'2026-10-14',time:'09:00',endTime:'10:00',triggers:[{anchor:'end',offsetMinutes:5}]};
 assert.equal(readImportBackup(JSON.stringify(d)).data.reminders.rules[0].endTime,'10:00');
 for(const value of ['09:00','08:00','invalid']){d.reminders.rules[0].endTime=value;const before=JSON.stringify(d);assert.throws(()=>readImportBackup(before));assert.equal(JSON.stringify(d),before);}
});

test('simple repeats and cross-day location notes survive backup validation',()=>{
 for(const frequency of ['odd-weeks','even-weeks','month-end']){
  const data={reminders:{version:1,rules:[{id:'new',title:'跨日',source:{type:'custom'},kind:'time',date:'2026-10-15',time:'23:00',endDate:'2026-10-16',endTime:'01:00',location:'教室',note:'带资料',repeat:{frequency},triggers:[{anchor:'end',offsetMinutes:0}]}],history:[]}};
  assert.deepEqual(validateReminderBackup(JSON.parse(JSON.stringify(data))),data);
  data.reminders.rules[0].note={bad:true};assert.throws(()=>validateReminderBackup(data),/文字/);
 }
});
