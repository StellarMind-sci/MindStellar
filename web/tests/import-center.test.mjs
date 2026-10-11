import test from 'node:test';
import assert from 'node:assert/strict';
import * as imports from '../modules/timetable-importers.mjs';
test('whole backup rejects malformed render-facing fields before restore',()=>{
 const base={version:1,goals:{dailyHours:4,dailyTasks:3},events:[],sessions:[],tasks:[]};
 for(const session of [{mode:1},{log:{}},{skillNodes:[null]}]){
  assert.throws(()=>imports.readImportBackup(JSON.stringify({...base,sessions:[{startAt:'2026-10-06T09:00:00',durationSec:1800,focus:4,mode:'focus30',...session}]})),/备份/);
 }
 for(const event of [{title:'x',date:1},{title:'x',date:'2026-10-06',records:[{text:1}]}])assert.throws(()=>imports.readImportBackup(JSON.stringify({...base,events:[event]})),/备份/);
});
test('rows preserve odd weeks and explicit times',()=>{
 assert.equal(typeof imports.parseImportRows,'function');
 const result=imports.parseImportRows([['课程名称','星期','节次','周次','教师','地点','开始时间','结束时间'],['高等数学','周二','1-2','1-8单周','张老师','A101','08:00','09:40']]);
 assert.equal(result.courses[0].courseName,'高等数学');assert.deepEqual(result.courses[0].weeks,[1,3,5,7]);assert.equal(result.courses[0].endTime,'09:40');
 assert.throws(()=>imports.parseImportRows([['课程名称','星期','节次','周次'],['错误','周八','1-2','1-8']]),/星期/);
});
test('backup validation rejects incomplete data and preserves cards',()=>{
 assert.equal(typeof imports.readImportBackup,'function');assert.throws(()=>imports.readImportBackup('{"version":1}'),/备份/);
 const result=imports.readImportBackup(JSON.stringify({id:'a',name:'备份计划',weekCount:8,cards:[{id:'c',title:'数学',type:'course',weekdays:[2],startTime:'08:00',endTime:'09:40',weekRule:{mode:'custom',weeks:[1,3]}}]}));
 assert.equal(result.plans[0].cards[0].title,'数学');assert.deepEqual(result.plans[0].cards[0].weekRule.weeks,[1,3]);
});
test('import fills selected plan without mutating original or other data',()=>{
 assert.equal(typeof imports.applyImportToPlan,'function');
 const state={events:[{id:'keep'}],timetable:{selectedPlanId:'a',plans:[{id:'a',name:'当前',weekCount:8,timeline:[{id:'1',startTime:'08:00',endTime:'08:45'},{id:'2',startTime:'09:00',endTime:'09:45'}],cards:[]},{id:'b',name:'其他',cards:[]}]}};
 const timetable=imports.parseHtmlTimetable('<table><tr><th>课程名称</th><th>星期</th><th>节次</th><th>周次</th></tr><tr><td>数学</td><td>周二</td><td>1-2</td><td>1-8</td></tr></table>');
 const next=imports.applyImportToPlan(state,timetable,'append');
 assert.equal(state.timetable.plans[0].cards.length,0);assert.equal(next.timetable.plans[0].cards[0].title,'数学');assert.equal(next.timetable.plans[0].cards[0].endTime,'09:45');assert.deepEqual(next.events,[{id:'keep'}]);assert.deepEqual(next.timetable.plans[1].cards,[]);
});

test('HTML accepts td headers, merged weekday grid and odd weeks',()=>{
 const flat=imports.parseHtmlTimetable('<table><tr><td>课程名称</td><td>星期</td><td>节次</td><td>周次</td></tr><tr><td>数学</td><td>周一</td><td>1</td><td>1-8单周</td></tr></table>');assert.deepEqual(flat.courses[0].weeks,[1,3,5,7]);
 assert.equal(typeof imports.parseImportGrid,'function');
 const grid=imports.parseImportGrid([['节次','星期一','星期二'],['1-2','高等数学\n教师：张老师\n1-8周(单)\n地点：A101','']]);assert.equal(grid.courses[0].courseName,'高等数学');assert.equal(grid.courses[0].weekday,1);assert.deepEqual(grid.courses[0].weeks,[1,3,5,7]);assert.equal(grid.courses[0].teacher,'张老师');
});
test('backup accepts actual version 1 format while rejecting corrupt time cards',async()=>{
 const {readFile}=await import('node:fs/promises');const actual=await readFile(new URL('../../mindstellar-backup-2026-08-01.json',import.meta.url),'utf8');assert.equal(imports.readImportBackup(actual).data.version,1);
 assert.throws(()=>imports.readImportBackup(JSON.stringify({name:'broken',cards:[{title:'x',weekdays:[1],weekRule:{mode:'custom',weeks:[99]}}]})),/周次/);
});

test('full backup rejects null records before replacing state',()=>{
 const bad={version:1,goals:{dailyHours:4,dailyTasks:3},events:[],sessions:[],tasks:[null]};
 assert.throws(()=>imports.readImportBackup(JSON.stringify(bad)),/tasks|任务|记录/);
});
test('formatted Excel date cells retain clock time',()=>{
 const result=imports.parseImportRows([['课程名称','星期','周次','开始时间','结束时间'],['数学',1,'1-4',new Date('1899-12-30T08:00:00Z'),new Date('1899-12-30T09:40:00Z')]]);
 assert.equal(result.courses[0].startTime,'08:00');assert.equal(result.courses[0].endTime,'09:40');
});

test('replacement preserves general arrangements and other plans',()=>{
 const state={timetable:{selectedPlanId:'a',plans:[{id:'a',name:'课程',cards:[{id:'g',type:'general',title:'吃饭',weekdays:[1],startTime:'12:00',endTime:'13:00'},{id:'c',type:'course',title:'旧课',weekdays:[1],startTime:'08:00',endTime:'09:00'}]}]}};
 const incoming=imports.parseImportRows([['课程名称','星期','周次','开始时间','结束时间'],['新课',2,'1-4','10:00','11:00']]);
 assert.deepEqual(imports.applyImportToPlan(state,incoming,'replace-semester').timetable.plans[0].cards.map(c=>c.title),['吃饭','新课']);
});
