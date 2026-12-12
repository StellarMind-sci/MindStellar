import test from 'node:test';
import assert from 'node:assert/strict';
import {planAcademicImport} from '../modules/academic-sync.mjs';
import {createPlan,normalizeWorkspace} from '../modules/timetable-workspace.mjs';
const state=()=>({events:[{id:'keep'}],timetable:{selectedPlanId:'p',plans:[createPlan({id:'p',name:'计划',startDate:'2026-08-31',cards:[{id:'manual',type:'general',title:'自己的安排',startTime:'21:00',endTime:'22:00',weekdays:[1]}]})]}});
const capture=(location='A101')=>({source:{id:'ahnu:account:301',label:'安徽师大',adapterVersion:'1.0.0'},courseRefs:[{group:'lesson-1'}],timetable:{schema:'mindstellar.timetable.v1',semester:{name:'秋季',startDate:'2026-08-31'},courses:[{courseName:'数学',weekday:1,startPeriod:1,endPeriod:2,weeks:[1,3],startTime:'08:00',endTime:'09:35',location}]},periods:[],warnings:[]});
test('first import, normalization and repeated import preserve ids without duplicating',()=>{
 const s=state(),original=JSON.stringify(s);const first=planAcademicImport(s,capture(),'append',{startDate:'2026-08-31'});
 assert.equal(JSON.stringify(s),original);assert.equal(first.next.timetable.plans[0].cards.length,2);
 const persisted={...first.next,timetable:normalizeWorkspace(JSON.parse(JSON.stringify(first.next.timetable)))};
 const second=planAcademicImport(persisted,capture(),'append',{startDate:'2026-08-31'});
 assert.equal(second.counts.unchanged,1);assert.deepEqual(second.next.timetable.plans[0].cards,persisted.timetable.plans[0].cards);
 assert.equal(second.next.timetable.plans[0].importSources[0].source.id,'ahnu:account:301');
});
test('changed course updates only its own source and shows before and after',()=>{
 const first=planAcademicImport(state(),capture(),'append',{}).next;
 const next=planAcademicImport(first,capture('B202'),'append',{});
 assert.equal(next.counts.updated,1);assert.equal(next.changes[0].before[0].location,'A101');assert.equal(next.changes[0].after[0].location,'B202');
 assert.equal(next.next.timetable.plans[0].cards.find(c=>c.type==='course').location,'B202');
 assert.ok(next.next.timetable.plans[0].cards.some(c=>c.id==='manual'));
});
test('preview corrections stay protected on later import',()=>{
 const input=capture();input.originalTimetable=structuredClone(input.timetable);input.timetable.courses[0].note='已纠正';
 const first=planAcademicImport(state(),input,'append',{}).next;
 const second=planAcademicImport(first,capture(),'append',{});
 assert.equal(second.next.timetable.plans[0].cards.find(c=>c.type==='course').note,'已纠正');
});
test('preview can fill an unknown source time without requiring a guessed period mapping',()=>{
 const input=capture();input.originalTimetable=structuredClone(input.timetable);input.originalTimetable.courses[0].startTime='';input.originalTimetable.courses[0].endTime='';
 const result=planAcademicImport(state(),input,'append',{periods:[]});
 assert.equal(result.next.timetable.plans[0].cards.find(c=>c.type==='course').startTime,'08:00');
});
test('manual edit and manual delete both survive incoming update',()=>{
 const first=planAcademicImport(state(),capture(),'append',{}).next;
 first.timetable.plans[0].cards.find(c=>c.type==='course').note='我的笔记';
 let result=planAcademicImport(first,capture('B202'),'append',{});
 assert.equal(result.counts.protected,1);assert.equal(result.next.timetable.plans[0].cards.find(c=>c.type==='course').note,'我的笔记');
 first.timetable.plans[0].cards=first.timetable.plans[0].cards.filter(c=>c.type!=='course');
 result=planAcademicImport(first,capture('B202'),'append',{});
 assert.equal(result.counts.protected,1);assert.equal(result.next.timetable.plans[0].cards.length,1);
});
test('removed remote lesson is listed; manual changes protect removal; new account remains separate',()=>{
 const input=capture();input.courseRefs.push({group:'lesson-2'});input.timetable.courses.push({...input.timetable.courses[0],courseName:'物理',weekday:2});
 const first=planAcademicImport(state(),input,'append',{}).next;
 const updated=planAcademicImport(first,capture(),'append',{});
 assert.equal(updated.counts.removed,1);assert.equal(updated.next.timetable.plans[0].cards.length,2);
 first.timetable.plans[0].cards.find(c=>c.title==='物理').title='我改的物理';
 assert.equal(planAcademicImport(first,capture(),'append',{}).counts.protected,1);
 const other=capture();other.source.id='ahnu:other:301';assert.equal(planAcademicImport(first,other,'append',{}).counts.added,1);
});
test('unknown time and date fail before state mutation; personal calendar anchor is protected',()=>{
 const s=state(),input=capture();input.timetable.courses[0].startTime='';input.timetable.courses[0].endTime='';
 assert.throws(()=>planAcademicImport(s,input,'append',{periods:[]}),/补全/);
 const first=planAcademicImport(s,capture(),'append',{}).next;
 first.timetable.plans[0].startDate='2026-09-07';
 assert.equal(planAcademicImport(first,capture(),'append',{}).next.timetable.plans[0].startDate,'2026-09-07');
});

test('corrected period mapping persists and protects resolved course times on reimport',()=>{
 const input=capture();input.timetable.courses[0].startTime='';input.timetable.courses[0].endTime='';
 input.periods=[{index:1,startTime:'08:00',endTime:'08:45'},{index:2,startTime:'08:50',endTime:'09:35'}];
 const first=planAcademicImport(state(),input,'append',{periods:[{startTime:'09:00',endTime:'09:45'},{startTime:'09:50',endTime:'10:35'}]}).next;
 assert.equal(first.timetable.plans[0].timeline[0].startTime,'09:00');
 const second=planAcademicImport(first,input,'append',{});
 assert.equal(second.next.timetable.plans[0].cards.find(c=>c.type==='course').startTime,'09:00');
 assert.equal(second.counts.protected,1);
});
