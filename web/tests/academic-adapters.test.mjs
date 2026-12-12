import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseAcademicCapture} from '../modules/academic-adapters.mjs';
import {collectEams} from '../academic-bridge/collect-eams.mjs';
import {ACADEMIC_SCHOOLS, schoolForUrl} from '../academic-bridge/schools.mjs';
const sample=JSON.parse(await readFile(new URL('./fixtures/academic-ahnu-sanitized.json',import.meta.url)));
const occurrences=JSON.parse(await readFile(new URL('./fixtures/academic-ahnu-occurrences.json',import.meta.url)));
const clone=()=>structuredClone(sample);
test('generic EAMS version shares validation but isolates origins and never inherits AHNU identity',()=>{
 const input=clone();input.schoolId='generic-eams';input.source.origin='https://jw.example.edu.cn';
 const a=parseAcademicCapture(input);assert.match(a.source.id,/jw.example.edu.cn/);
 input.source.origin='https://other.example.edu.cn';assert.notEqual(a.source.id,parseAcademicCapture(input).source.id);
 input.schoolId='ahnu';assert.throws(()=>parseAcademicCapture(input),/来源/);
 input.schoolId='generic-eams';input.source.origin='file:///test';assert.throws(()=>parseAcademicCapture(input),/来源/);
 input.source.origin='https://jw.example.edu.cn';input.adapterVersion='99';assert.throws(()=>parseAcademicCapture(input),/版本/);
});
const rows=result=>result.timetable.courses.flatMap((c,i)=>c.weeks.map(week=>[result.courseRefs[i].group, c.weekday, week,Number(c.startTime.replace(':','')),Number(c.endTime.replace(':','')),c.location.replace(/\*$/,'')].join('|'))).sort();
test('AHNU sample preserves every one of 312 independently observed occurrences',()=>{
 const result=parseAcademicCapture(clone());
 assert.equal(result.timetable.courses.length,29);
 assert.deepEqual(rows(result),occurrences.map(s=>[String(s.lessonId),s.weekday,s.week,s.startTime,s.endTime,s.room].join('|')).sort());
 assert.equal(result.timetable.semester.startDate,'2026-08-31');
 assert.equal(result.periods.length,13);
 assert.equal(result.periods[2].startTime,'09:50');
 assert.ok(result.warnings.length>0);
});
test('unknown fields remain blank, invalid rows and missing lessons never disappear',()=>{
 let input=clone();input.activities[0].room=null;input.activities[0].teachers=[];input.semester.startDate='';
 const result=parseAcademicCapture(input);assert.equal(result.timetable.courses[0].location,'');assert.equal(result.timetable.semester.startDate,'');
 input=clone();input.activities[2].weekIndexes=[];assert.throws(()=>parseAcademicCapture(input),/周次/);
 input=clone();input.activities=input.activities.filter(a=>a.lessonId!==100);assert.throws(()=>parseAcademicCapture(input),/课程/);
 input=clone();input.activities[0].weekIndexes=[1,'x'];assert.throws(()=>parseAcademicCapture(input),/周次/);
});
test('non-contiguous periods split into exact contiguous segments without filling holes',()=>{
 const input=clone();input.activities=[{...input.activities[0],units:[1,2,4],startUnit:1,endUnit:4}];input.lessonIds=[input.activities[0].lessonId];
 const result=parseAcademicCapture(input);
 assert.deepEqual(result.timetable.courses.map(c=>[c.startPeriod,c.endPeriod,c.startTime,c.endTime]),[[1,2,'08:00','09:35'],[4,4,'10:40','11:25']]);
});
test('school recognition is constrained to the observed origin and route',()=>{
 assert.equal(schoolForUrl('https://jw.ahnu.edu.cn/student/for-std/course-table')?.id,'ahnu');
 assert.equal(schoolForUrl('https://jw.ahnu.edu.cn.evil.invalid/student/for-std/course-table'),null);
 assert.equal(schoolForUrl('https://jw.ahnu.edu.cn/student/login'),null);
});
test('collector reports login expiry and never returns a partial capture',async()=>{
 const before={document:globalThis.document,location:globalThis.location,fetch:globalThis.fetch};
 try{
 globalThis.location=new URL('https://jw.ahnu.edu.cn/student/for-std/course-table');
 globalThis.document={querySelector:()=>({value:'301'})};
 globalThis.fetch=async()=>({ok:true,redirected:false,headers:{get:()=> 'text/html'},text:async()=>'<form>登录</form>'});
 const result=await collectEams(ACADEMIC_SCHOOLS[0]);
 assert.match(result.error,/登录/);
 assert.equal(result.schema,undefined);
 }finally{Object.assign(globalThis,before);}
});
