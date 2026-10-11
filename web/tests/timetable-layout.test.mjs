import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createPlan, normalizeWorkspace } from '../modules/timetable-workspace.mjs';
const url = new URL('../modules/timetable-layout.mjs', import.meta.url);
const L = existsSync(url) ? await import(url) : {};
const plan = cards => createPlan({id:'p',name:'测试',startDate:'2026-09-07',weekCount:6,timeline:[{id:'s',label:'1',startTime:'08:00',endTime:'09:00'}],cards});
const card = (id,weeks,start='08:00',end='09:00',extra={}) => ({id,type:'course',title:id,startTime:start,endTime:end,weekdays:[1],weekRule:{mode:'custom',weeks},...extra});

test('formal card display options survive workspace normalization without changing legacy records', () => {
  const source = {plans:[plan([card('a',[1],undefined,undefined,{display:{teacher:true,location:false,weeks:true}})])],courses:[{id:'legacy',courseName:'旧数据'}]};
  const normalized = normalizeWorkspace(source);
  assert.equal(normalized.plans[0].cards[0].display?.teacher,true);
  assert.equal(normalized.plans[0].cards[0].display?.location,false);
  assert.equal(normalized.plans[0].cards[0].display?.weeks,true);
  assert.deepEqual(normalized.courses,source.courses);
});
test('formal time and week parsing validates bounds and numeric typing', () => {
  assert.equal(typeof L.normalizeClock,'function');
  assert.equal(L.normalizeClock('830'),'08:30');
  assert.equal(L.normalizeClock('8:05'),'08:05');
  assert.equal(L.clockMinutes('09:30'),570);
  assert.deepEqual(L.parseWeekText('1-3,5',6),[1,2,3,5]);
  for(const bad of ['2500','8:90','']) assert.throws(()=>L.normalizeClock(bad));
  for(const bad of ['0','7','3-1','']) assert.throws(()=>L.parseWeekText(bad,6));
});
test('formal projection hides expired cards, skips exceptions and avoids ghost collisions', () => {
  assert.equal(typeof L.projectTimetable,'function');
  const p=plan([card('active',[2]),card('blocked',[3]),card('expired',[1]),card('future',[3,5],'09:00','10:00',{exceptions:[{week:3,action:'skip'}]}),card('near',[3],'10:00','11:00'),card('far',[6],'10:15','11:00')]);
  const result=L.projectTimetable(p,2,new Date(2026,8,19,12));
  assert.deepEqual(result.occurrences.map(x=>x.cardId),['active','near','future']);
  const future=result.occurrences.find(x=>x.cardId==='future');
  assert.equal(future.nextWeek,5);
  assert.equal(future.nextDate,'2026-10-05');
  assert.equal(future.ghost,true);
});
test('each weekday is projected independently and day-specific exceptions apply', () => {
  assert.equal(typeof L.projectTimetable,'function');
  const p=plan([card('multi',[2,3],'08:00','09:00',{weekdays:[1,3],exceptions:[{week:2,weekday:1,action:'skip'}]})]);
  const items=L.projectTimetable(p,2).occurrences;
  assert.equal(items.find(x=>x.weekday===1).ghost,true);
  assert.equal(items.find(x=>x.weekday===3).ghost,false);
});
test('duration and partial starts have proportional geometry; active collisions have lanes', () => {
  assert.equal(typeof L.projectTimetable,'function');
  const p=plan([card('short',[2],'08:00','08:30'),card('long',[2],'08:15','09:15'),card('adjacent',[2],'09:15','09:16')]);
  const items=L.projectTimetable(p,2).occurrences;
  assert.equal(items[1].height,items[0].height*2);
  assert.equal(items[1].top,25.5);
  assert.equal(items[0].laneCount,2);
  assert.equal(items[1].laneCount,2);
  assert.notEqual(items[0].lane,items[1].lane);
  assert.equal(items[2].laneCount,1);
  assert.ok(Math.abs(items[2].height-1.7)<.00001);
});
test('legacy incomplete time data remains accessible without mutating source', () => {
  assert.equal(typeof L.projectTimetable,'function');
  const p=plan([card('bad',[2],'',''),card('valid',[2],'08:00','09:00')]);
  p.timeline[0].endTime='';
  const before=JSON.stringify(p);
  const result=L.projectTimetable(p,2);
  assert.equal(result.timeline[0].endTime,'08:45');
  assert.deepEqual(result.unscheduledCards.map(x=>x.id),['bad']);
  assert.equal(JSON.stringify(p),before);
});
test('week dates honor Sunday starts and current week does not reset to one', () => {
  assert.equal(typeof L.weekDate,'function');
  const p=plan([]);
  assert.equal(L.weekDate(p,2,1),'2026-09-14');
  assert.equal(L.currentPlanWeek(p,new Date(2026,8,19,23,59)),2);
  p.weekStartsOn=7;p.startDate='2026-09-06';
  assert.equal(L.weekDate(p,2,7),'2026-09-13');
  assert.equal(L.weekDate(p,2,1),'2026-09-14');
});
test('timeline validation rejects overlaps and preserves hidden slots for editing', () => {
  assert.equal(typeof L.validateTimeline,'function');
  const slots=[{startTime:'08:00',endTime:'08:45',hidden:true},{startTime:'09:00',endTime:'09:45'}];
  assert.equal(L.validateTimeline(slots),true);
  assert.throws(()=>L.validateTimeline([]));
  assert.throws(()=>L.validateTimeline([{startTime:'08:00',endTime:'09:15'},{startTime:'09:00',endTime:'09:45'}]));
});

test('short timeline labels stay readable without stretching minute geometry or overlapping',()=>{
 const p=createPlan({timeline:[{startTime:'08:00',endTime:'08:45'},{startTime:'14:00',endTime:'14:45'},{startTime:'15:00',endTime:'15:01'},{startTime:'15:01',endTime:'15:02'}]});
 const result=L.projectTimetable(p,1);
 assert.ok(Array.isArray(result.labels),'projection supplies separate readable labels');
 assert.equal(result.timeline[0].endMinute-result.timeline[0].startMinute,45);
 assert.equal(result.labels[0].height,result.labels[1].height);
 assert.ok(result.labels[2].height>=32);
 assert.ok(result.labels[3].top>=result.labels[2].top+result.labels[2].height);
 assert.ok(result.height>=result.labels[3].top+result.labels[3].height);
 assert.ok(result.gaps.some(g=>g.startTime==='08:45'&&g.endTime==='14:00'));
 assert.equal(result.labels[2].anchor,714.85);
});
