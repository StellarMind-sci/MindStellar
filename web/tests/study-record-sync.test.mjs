import test from 'node:test';
import assert from 'node:assert/strict';
import {studyProjection,changesBetween,applyStudyRow,nextStamp,recordBatches} from '../modules/study-record-sync.mjs';

test('an empty new client imports existing records without publishing deletions or device settings',()=>{
 const empty={tasks:[],sessions:[],timetable:{plans:[]},settings:{localDirectory:'device only'}};
 const before=studyProjection(empty),after=studyProjection(structuredClone(empty));
 assert.deepEqual(changesBetween(before,after),[]);
 const remote={key:'tasks/ia',value:{id:'a',name:'复习'}};
 applyStudyRow(empty,remote);assert.deepEqual(empty.tasks,[remote.value]);
 assert.deepEqual(empty.settings,{localDirectory:'device only'});
});
test('independent task, timetable and focus records survive edits and tombstones',()=>{
 const previous={tasks:[{id:'a',name:'旧版'}],sessions:[{id:'s'}],timetable:{plans:[{id:'p',cards:[{id:'c'}]}]}};
 const edited=structuredClone(previous);edited.tasks=[];edited.timetable.plans[0].cards.push({id:'d'});
 const other=structuredClone(previous);other.tasks.push({id:'b',name:'独立修改'});
 const changes=changesBetween(studyProjection(previous),studyProjection(edited));
 for(const row of changes)applyStudyRow(other,row);
 assert.deepEqual(other.tasks,[{id:'b',name:'独立修改'}]);assert.deepEqual(other.sessions,[{id:'s'}]);
 assert.equal(other.timetable.plans[0].cards.length,2);
});
test('stamps advance past the last observed edit and file transfer batches stay bounded',()=>{
 const newer=nextStamp(),later=nextStamp(newer);assert.ok(later>newer);
 const rows=Array.from({length:22},(_,id)=>({key:'knowledge/'+id,value:'a'.repeat(120000)}));
 const batches=recordBatches(rows);assert.deepEqual(batches.flat(),rows);
 for(const batch of batches)assert.ok(JSON.stringify(batch).length<1024*1024);
});
