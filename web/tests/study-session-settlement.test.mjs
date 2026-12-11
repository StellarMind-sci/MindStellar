import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createSkillTreeHost} from '../modules/skill-tree-host.mjs';
import {createFlow,transitionFlow,reserveFlowDraft} from '../modules/flow-domain.mjs';
async function fixture(timer){let state={sp:100,sessions:[],streak:{count:0,lastActiveDate:null},settings:{plugins:{}}};const api={getState:()=>state,today:()=> '2026-11-08',isEnabled:()=>false,toast(){},commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(state);fn(draft);guard?.();state=draft;return true;}};const service=createSkillTreeService(api);await service.initialize();const host=createSkillTreeHost(api,service,{timer:()=>timer,readAllocations:rows=>rows,refresh(){}});return {api,host};}
const at=Date.parse('2026-11-08T10:00:00Z');
const base=(seconds)=>({sourceId:'study-one',mode:'free',duration:seconds,remaining:0,elapsedSeconds:seconds,elapsedMs:seconds*1000,intervals:[{start:at,end:at+seconds*1000}],startedAt:new Date(at).toISOString(),endedAt:new Date(at+seconds*1000).toISOString(),selectedSkillNodes:[],skillCapture:[],selectedTaskId:null});
test('free learning below900 cannot enter the record host; exact900 records/rewards once',async()=>{
 const short=await fixture(base(899));await assert.rejects(short.host.recordTimer('',3),/15 分钟/);assert.equal(short.api.getState().sessions.length,0);
 const {api,host}=await fixture(base(900));await host.recordTimer('done',3);assert.equal(api.getState().sp,101);assert.equal(api.getState().streak.count,1);assert.equal(api.getState().sessions[0].studyIntervals.length,1);
 await host.recordTimer('done',3);assert.equal(api.getState().sp,101);assert.equal(api.getState().sessions.length,1);
});
test('saved end time is actual end, not delayed log save; flow SP and reserve settle atomically once',async()=>{
 const timer=base(3600);timer.flow=createFlow({id:timer.sourceId,stake:10,thresholdMinutes:30,now:at});
 const {api,host}=await fixture(timer);await api.commit(draft=>{reserveFlowDraft(draft,timer.flow,{sourceId:timer.sourceId,now:at});draft.activeStudySession=structuredClone(timer);});
 timer.flow=transitionFlow(timer.flow,{type:'end',now:at+3600000});
 assert.equal(api.getState().sp,89);await host.recordTimer('deep study',5);const record=api.getState().sessions[0];
 assert.equal(record.endAt,timer.endedAt);assert.equal(record.flow.seconds,3600);assert.equal(record.flow.qualified,true);
 // Base round(4*5/3)=7, bonus floor(7*.2)=1, stake profit floor(10*.05)=0.
 assert.equal(api.getState().sp,108);assert.equal(api.getState().activeStudySession,null);assert.equal(api.getState().flowCount,1);
 await host.recordTimer('deep study',5);assert.equal(api.getState().sp,108);assert.equal(api.getState().flowCount,1);
});
test('rest cannot enter study settlement',async()=>{const timer={...base(900),mode:'break-custom'};const {api,host}=await fixture(timer);await assert.rejects(host.recordTimer('',3),/休息/);assert.equal(api.getState().sessions.length,0);});
