import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeTimetableFile,installTimetableFileIntake} from '../src/timetable-file-intake.mjs';
const data={name:'课表.json',type:'application/json',base64:Buffer.from('{"课程":"数学"}').toString('base64')};
test('shared bytes retain filename, MIME and Unicode; canceled picker remains null',async()=>{
 const file=decodeTimetableFile(data);assert.equal(file.name,'课表.json');assert.equal(file.type,'application/json');assert.equal(await file.text(),'{"课程":"数学"}');assert.equal(decodeTimetableFile(null),null);assert.throws(()=>decodeTimetableFile({error:'读取失败'}),/读取失败/);
});
test('cold share waits for parser and storage and passes through the shared preview only once',async()=>{
 let pending=data,calls=0,taken=0;const target={setInterval(){return 1;},clearInterval(){},addEventListener(){}};
 const plugin={async pick(){return {file:data};},async addListener(){},async takePending(){taken++;const file=pending;pending=null;return {file};}};
 const drain=installTimetableFileIntake({plugin,target});await drain();assert.equal(taken,0);
 target.importTimetableFile=async file=>{calls++;assert.equal(await file.text(),'{"课程":"数学"}');};await drain();assert.equal(taken,0);
 target.__mindstellarNativeStorageReady={};await drain();await drain();assert.equal(calls,1);
 assert.equal((await target.__mindstellarTimetableFiles.pick()).name,'课表.json');
});
