import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createSkillTreeHost} from '../modules/skill-tree-host.mjs';
test('automatic timer settlement keeps locked skill minutes pending without granting progress',async()=>{
 let state={sp:0,sessions:[]};const api={getState:()=>state,today:()=> '2026-11-10',toast(){},isEnabled:()=>true,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(state);fn(draft);guard?.();state=draft;return true;}};
 const service=createSkillTreeService(api);await service.initialize();await service.dispatch({type:'node.create',data:{id:'base',targetMinutes:60}});await service.dispatch({type:'node.create',data:{id:'locked',targetMinutes:60,prerequisites:[{nodeId:'base'}]}});
 const at=Date.parse('2026-11-10T10:00:00Z');const timer={sourceId:'locked-study',mode:'free',elapsedMs:900000,intervals:[{start:at,end:at+900000}],startedAt:new Date(at).toISOString(),endedAt:new Date(at+900000).toISOString(),selectedSkillNodes:['locked'],skillCapture:[],selectedTaskId:'task'};
 const host=createSkillTreeHost(api,service,{timer:()=>timer,readAllocations(){throw Error('automatic save must not read hidden editor');},refresh(){}});
 const before=structuredClone(state.skillTree);await host.recordTimer('',3,{automatic:true});assert.equal(state.sessions.length,1);assert.equal(state.sessions[0].pendingSkillAllocation.allocations[0].minutes,15);assert.equal(state.sessions[0].taskId,'task');assert.deepEqual(state.skillTree,before);assert.equal(state.sp,1);await host.recordTimer('',3,{automatic:true});assert.equal(state.sp,1);
});

test('automatic completion preserves an invalid allocation draft while recording valid basic minutes',async()=>{
 let state={sp:0,sessions:[]};const api={getState:()=>state,today:()=> '2026-11-10',toast(){},isEnabled:()=>true,commit:async fn=>{const draft=structuredClone(state);fn(draft);state=draft;return true;}};
 const service=createSkillTreeService(api);await service.initialize();await service.dispatch({type:'node.create',data:{id:'learn',targetMinutes:60}});
 const at=Date.parse('2026-11-10T10:00:00Z');const timer={sourceId:'draft-study',mode:'free',elapsedMs:900000,intervals:[{start:at,end:at+900000}],startedAt:new Date(at).toISOString(),endedAt:new Date(at+900000).toISOString(),selectedSkillNodes:['learn'],skillCapture:[],logEditor:{text:'草稿',taskId:'task',focus:3,skillNodes:['learn'],allocations:[{nodeId:'learn',value:'bad'}]}};
 const host=createSkillTreeHost(api,service,{timer:()=>timer,readAllocations(){throw Error('hidden DOM');},refresh(){}});await host.recordTimer('',3,{automatic:true});assert.equal(state.sessions[0].log,'草稿');assert.equal(state.sessions[0].skillAllocations[0].minutes,15);assert.equal(state.sessions[0].logEditorDraft.allocations[0].value,'bad');
});
