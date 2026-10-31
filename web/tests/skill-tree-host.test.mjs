import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createSkillTreeHost} from '../modules/skill-tree-host.mjs';

async function fixture(){
 let state={sp:0,sessions:[],settings:{plugins:{'skill-tree':{status:'installed',enabled:true}}}};
 const api={getState:()=>state,today:()=> '2026-10-23',toast:()=>{},isEnabled:()=>state.settings.plugins['skill-tree'].enabled,
  commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(state);fn(draft);guard?.();state=draft;return true;}};
 const service=createSkillTreeService(api);await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',targetMinutes:120}});
 const host=createSkillTreeHost(api,service,{refresh:()=>{}});
 const record={sourceId:'source',totalMinutes:20,startAt:'2026-10-23T09:00:00Z',log:'original',allocations:[{nodeId:'a',phaseId:state.skillTree.nodes[0].activePhaseId,minutes:20}]};
 await host.recordLearning(record);
 return {api,service,host,record};
}

test('review1 disabled allocation removal rejects; metadata edit preserves exact authority and pending intent',async()=>{
 const {api,host,service}=await fixture();api.getState().settings.plugins['skill-tree'].enabled=false;
 const before=structuredClone(api.getState());
 await assert.rejects(host.editSession('source',{log:'clear',focus:4,taskId:null},[],before.skillTree.revision),/启用|停用/);
 assert.deepEqual(api.getState(),before);
 await host.editSession('source',{log:'metadata only',focus:4,taskId:null},undefined,before.skillTree.revision);
 assert.equal(api.getState().sessions[0].log,'metadata only');assert.deepEqual(api.getState().sessions[0].skillAllocations,before.sessions[0].skillAllocations);assert.deepEqual(api.getState().skillTree,before.skillTree);assert.equal(api.getState().sp,before.sp);
 const source=api.getState().sessions[0];source.pendingSkillAllocation={sourceId:source.id,totalMinutes:20,allocations:source.skillAllocations,reason:'fixture pending'};
 await host.editSession('source',{log:'pending metadata',focus:3,taskId:null},undefined,service.readSnapshot().revision);
 assert.equal(api.getState().sessions[0].pendingSkillAllocation.reason,'fixture pending');
});

test('review2 legacy metadata edits retain skillNodes without inventing minute allocation or growth',async()=>{
 const {api,host,service}=await fixture();
 const original={id:'legacy',startAt:'2020-01-01T09:00:00Z',endAt:'2020-01-01T10:00:00Z',durationSec:3600,mode:'focus60',skillNodes:['a','unknown-old'],log:'old',focus:3};api.getState().sessions.push(original);
 const before=structuredClone(api.getState());
 await host.editSession('legacy',{log:'edited',focus:5,taskId:null},[],service.readSnapshot().revision);
 const edited=api.getState().sessions.find(s=>s.id==='legacy');assert.deepEqual(edited.skillNodes,original.skillNodes);assert.equal(Object.hasOwn(edited,'skillAllocations'),false);assert.equal(edited.durationSec,original.durationSec);assert.equal(edited.startAt,original.startAt);assert.deepEqual(api.getState().skillTree,before.skillTree);assert.equal(api.getState().sp,before.sp);
 await host.editSession('legacy',{log:'only text'},undefined,service.readSnapshot().revision);assert.equal(api.getState().sessions.find(s=>s.id==='legacy').focus,5);assert.equal(api.getState().sessions.find(s=>s.id==='legacy').endAt,original.endAt);
 await assert.rejects(host.editSession('legacy',{log:'count again',focus:3},[{nodeId:'a',phaseId:service.readSnapshot().data.nodes[0].activePhaseId,minutes:60}],service.readSnapshot().revision),/旧记录/);
});
