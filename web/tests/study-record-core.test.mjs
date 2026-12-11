import test from 'node:test';
import assert from 'node:assert/strict';
import {createStudyRecordCore} from '../modules/study-record-core.mjs';

function fixture(extra = {}) {
  let state={sessions:[],sp:10,spHistory:[],settings:{plugins:{}},streak:{count:0,lastActiveDate:''},...extra};
  const timer={mode:'focus30',duration:1800,remaining:0,elapsedMs:1800000,sourceId:'study-core-1',startedAt:'2026-11-10T01:00:00Z',endedAt:'2026-11-10T01:30:00Z',selectedSkillNodes:[],selectedTaskId:null,intervals:[]};
  const api={getState:()=>state,today:()=> '2026-11-10',toast:()=>{},commit:async(mutator,{guard}={})=>{guard?.();const next=structuredClone(state);mutator(next);if(api.fail)throw Error('disk full');state=next;return state;},skillTreeBridge:{timer:()=>timer,refresh:()=>{},hasOpenLog:()=>false,readAllocations:rows=>rows}};
  return {api,timer,state:()=>state,core:createStudyRecordCore(api)};
}

test('learning settles and survives reinitialization without any installed skill plugin',async()=>{
 const f=fixture();await f.core.recordTimer('已完成',3,{automatic:true});
 assert.equal(f.state().sessions.length,1);assert.equal(f.state().sessions[0].log,'已完成');assert.equal(f.state().sp,12);
 await createStudyRecordCore(f.api).recordTimer('已完成',3,{automatic:true});assert.equal(f.state().sessions.length,1);assert.equal(f.state().sp,12);
 assert.equal(f.state().skillTree,undefined);
});
test('failed primary write leaves wallet and sessions unchanged and can be retried',async()=>{
 const f=fixture();f.api.fail=true;await assert.rejects(()=>f.core.recordTimer('',3,{automatic:true}));assert.equal(f.state().sp,10);assert.equal(f.state().sessions.length,0);
 f.api.fail=false;await f.core.recordTimer('',3,{automatic:true});assert.equal(f.state().sp,12);
});
test('uninstalled skill captured mid-session preserves allocation intent without awarding skill progress',async()=>{
 const f=fixture({skillTree:{revision:7,nodes:[],allocations:[{sourceId:'prior',nodeId:'n1',minutes:5}]}});
 f.timer.selectedSkillNodes=['n1'];f.timer.skillCaptureReady=true;f.timer.skillCapture=[{nodeId:'n1',phaseId:'phase1'}];
 await f.core.recordTimer('draft',4,{automatic:true});
 assert.equal(f.state().sessions[0].pendingSkillAllocation.allocations[0].minutes,30);assert.equal(f.state().skillTree.allocations.length,1);
 await f.core.editSession('study-core-1',{log:'updated'},undefined,7);assert.equal(f.state().sessions[0].log,'updated');assert.equal(f.state().skillTree.revision,7);
 await assert.rejects(()=>f.core.editSession('study-core-1',{},[],7),/启用/);
});
