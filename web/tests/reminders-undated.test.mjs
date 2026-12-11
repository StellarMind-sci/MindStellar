import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {validateReminderBackup} from '../modules/reminders-backup.mjs';
import {readImportBackup} from '../modules/timetable-importers.mjs';
import {occurrencesBetween} from '../modules/reminders-schedule.mjs';
const fixture=()=>({version:2,goals:{dailyHours:4,dailyTasks:3},tasks:[],events:[],sessions:[],keyDates:[{id:'synthetic-event',label:'合成待定事件',date:'',extra:{keep:true}}]});
test('undated important event survives strict backup and import without mutation',()=>{
 const data=fixture(),before=JSON.stringify(data);
 assert.equal(validateReminderBackup(data),data);
 assert.deepEqual(readImportBackup(before).data,data);
 assert.equal(JSON.stringify(data),before);
});
test('nonempty invalid event dates reject atomically with actionable Chinese guidance',()=>{
 for(const date of ['2026-02-29','2026-04-31','2026-13-01','not-a-date',null,42]){
  const data=fixture();data.keyDates[0].date=date;const before=JSON.stringify(data);
  assert.throws(()=>readImportBackup(before),/重要事件.*(重新选择|清空)/);
  assert.equal(JSON.stringify(data),before);
 }
 const data=fixture();data.keyDates[0].date='2028-02-29';assert.equal(validateReminderBackup(data),data);
});
test('undated event produces no time reminders even with a previous rule date',()=>{
 const rule={id:'synthetic-rule',title:'合成提醒',source:{type:'important-day',id:'synthetic-event'},kind:'time',date:'2026-10-31',time:'09:00',triggers:[{anchor:'start',offsetMinutes:0}],repeat:{frequency:'daily'}};
 assert.deepEqual(occurrencesBetween(rule,fixture(),new Date(2026,9,30).getTime(),new Date(2026,10,2).getTime()),[]);
});
const html=readFileSync(new URL('../知星MindStellar-v1.0.html',import.meta.url),'utf8');
const saveSource=html.slice(html.indexOf('async function saveKeyDates()'),html.indexOf('/* ==================== 每日寄语'));
test('host save allows undated events but rejects invalid dates before commit',async()=>{
 for(const date of ['', '2028-02-29','2026-02-29','bad']){
  let committed=null;const messages=[];
  const ctx=vm.createContext({v1KeyDatesDraft:[{id:'synthetic',label:'合成事件',date}],captureKeyDatesDraft(){},structuredClone,Date,toast:m=>messages.push(m),window:{__mindstellarExperienceApi:{commit:async fn=>{const s={};fn(s);committed=s;}}},renderCountdownBar(){},renderImportantEvents(){},closeModal(){}});
  vm.runInContext(saveSource,ctx);const result=await ctx.saveKeyDates();
  if(date===''||date==='2028-02-29'){assert.equal(result,true);assert.equal(committed.keyDates[0].date,date);}
  else{assert.equal(result,false);assert.equal(committed,null);assert.match(messages[0],/重新选择|清空/);}
 }
});
