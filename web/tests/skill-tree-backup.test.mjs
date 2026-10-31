import test from 'node:test';import assert from 'node:assert/strict';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {previewDataBackup,createDataManagementService} from '../modules/data-management.mjs';
import {normalizeState,stateToRows,rowsToState} from '../../mobile/src/state-codec.mjs';
const base=()=>({version:2,sp:44,goals:{dailyHours:4,dailyTasks:3},tasks:[],events:[],sessions:[]});
test('malformed authority and allocations rejected before overwrite in web restore and native codec',async()=>{
 const bad={...base(),skillTree:{version:1}};assert.throws(()=>previewDataBackup(JSON.stringify(bad)),/技能/);
 let writes=0;const service=createDataManagementService({getState:base,replace:async()=>writes++,today:()=> '2026-10-23'},{storage:{getItem:()=>null,setItem:()=>writes++}});
 await assert.rejects(service.restoreBackup(JSON.stringify(bad)));assert.equal(writes,0);assert.throws(()=>normalizeState(bad),/技能/);
 const corrupt={...base(),sessions:[{id:'s',startAt:'2026-10-23T00:00:00Z',durationSec:60,focus:3,skillAllocations:[{nodeId:'a',phaseId:'p',minutes:-1}]}]};assert.throws(()=>previewDataBackup(JSON.stringify(corrupt)),/分配/);assert.throws(()=>stateToRows(corrupt),/分配/);
});
test('complete authority, wallet and pending session round-trip; legacy remains accepted and migrates once',async()=>{
 let s=base();const service=createSkillTreeService({getState:()=>s,commit:async fn=>{const d=structuredClone(s);fn(d);s=d;return true;}});await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',targetMinutes:50}});
 const phaseId=s.skillTree.nodes[0].activePhaseId;await service.dispatch({type:'reference.add',nodeId:'a',reference:{id:'r',documentId:'doc',kind:'knowledge-quote',snapshot:{revision:1,text:'旧'}}});
 s.sessions=[{id:'s',startAt:'2026-10-23T00:00:00Z',durationSec:60,focus:3,skillNodes:['a'],skillAllocations:[],pendingSkillAllocation:{sourceId:'s',totalMinutes:1,allocations:[{nodeId:'a',phaseId,minutes:1}],reason:'阶段变化'}}];
 await service.dispatch({type:'settings.update',patch:{minutesPerSP:5}});
 await service.dispatch({type:'sp.contribute',nodeId:'a',sp:1,operationId:'spent'});
 await service.dispatch({type:'learning.allocate',sourceId:'real',totalMinutes:5,allocations:[{nodeId:'a',phaseId,minutes:5}]});
 await service.dispatch({type:'calibration.apply',nodeId:'a',phaseId,percent:100,proposalId:'cal',confirmed:true,expectedRevision:s.skillTree.revision,sourceSnapshot:{evidence:{text:'成果',references:[{snapshot:{revision:1,text:'旧'}}]}}});
 await service.dispatch({type:'template.save',treeId:s.skillTree.activeTreeId,title:'个人'});
 await service.dispatch({type:'phase.next',nodeId:'a',targetMinutes:80});
 for(const field of ['allocations','spContributions','calibrations','milestoneClaims','accessGrants','templates'])assert.ok(s.skillTree[field].length,field);
 const imported=previewDataBackup(JSON.stringify(s)).data;assert.deepEqual(imported,s);const restored=rowsToState(stateToRows(s));assert.deepEqual(restored.skillTree,s.skillTree);assert.equal(restored.sp,s.sp);assert.deepEqual(restored.sessions[0].pendingSkillAllocation,s.sessions[0].pendingSkillAllocation);
 let legacy=previewDataBackup(JSON.stringify(base())).data;assert.equal(normalizeState(legacy).skillTree,undefined);const oldService=createSkillTreeService({getState:()=>legacy,commit:async fn=>{const d=structuredClone(legacy);fn(d);legacy=d;return true;}});await oldService.initialize();const migrated=structuredClone(legacy);await oldService.initialize();assert.deepEqual(legacy,migrated);assert.equal(legacy.skillTree.migration.completed,true);assert.equal(legacy.sp,44);
});
