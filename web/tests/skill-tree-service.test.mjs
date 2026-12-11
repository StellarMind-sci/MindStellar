import test from 'node:test';import assert from 'node:assert/strict';import {createSkillTreeService} from '../modules/skill-tree-service.mjs';

test('review1 disabled existing learning cannot clear authority; trusted metadata-only keeps all associations',async()=>{
 let s={sp:0,sessions:[]},enabled=true,notifications=0;
 const service=createSkillTreeService({getState:()=>s,isEnabled:()=>enabled,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(s);fn(draft);guard?.();s=draft;return true;}});
 await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',targetMinutes:120}});
 const allocation={nodeId:'a',phaseId:s.skillTree.nodes[0].activePhaseId,minutes:20};
 await service.recordLearning({sourceId:'s',totalMinutes:20,allocations:[allocation]},draft=>draft.sessions.push({id:'s',skillNodes:['a'],skillAllocations:[allocation],durationSec:1200,log:'before'}));
 enabled=false;service.subscribe(()=>notifications++);const before=structuredClone(s);
 await assert.rejects(service.recordLearning({sourceId:'s',totalMinutes:20,allocations:[]},draft=>{draft.sessions[0].skillNodes=[];draft.sessions[0].skillAllocations=[];}),/停用/);
 assert.deepEqual(s,before);assert.equal(notifications,0);
 await service.recordLearning({sourceId:'s',metadataOnly:true},draft=>{draft.sessions[0].log='after';});
 assert.equal(s.sessions[0].log,'after');assert.deepEqual(s.sessions[0].skillAllocations,[allocation]);assert.deepEqual(s.skillTree,before.skillTree);assert.equal(s.sp,before.sp);assert.equal(notifications,1);
});

test('trusted learning transaction atomically records host reward, allocation, retry and pending intent',async()=>{
 let s={sp:0,sessions:[]},fail=false,notifications=0;
 const service=createSkillTreeService({getState:()=>s,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(s);fn(draft);if(fail)throw Error('disk');guard?.();s=draft;return true;}});
 await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',targetMinutes:30}});
 service.subscribe(()=>notifications++);
 const request={sourceId:'focus-a',totalMinutes:30,allocations:[{nodeId:'a',phaseId:s.skillTree.nodes[0].activePhaseId,minutes:30}]};
 const host=draft=>{if(!draft.sessions.some(x=>x.id==='focus-a')){draft.sessions.push({id:'focus-a'});draft.sp+=2;}};
 const before=structuredClone(s);fail=true;await assert.rejects(service.recordLearning(request,host));assert.deepEqual(s,before);assert.equal(notifications,0);
 fail=false;await service.recordLearning(request,host);await service.recordLearning(request,host);assert.equal(s.sp,22);assert.equal(s.sessions.length,1);assert.equal(s.skillTree.allocations.length,1);
 await service.dispatch({type:'node.archive',id:'a'});
 const outcome=await service.recordLearning({...request,sourceId:'focus-b',allowPending:true},draft=>draft.sessions.push({id:'focus-b'}));
 assert.equal(outcome.pending,true);assert.equal(s.sessions.length,2);assert.equal(s.skillTree.allocations.length,1);
});

test('trusted learning refuses locked/malformed allocations, stale revisions and plugin races without host writes',async()=>{
 let s={sp:0,sessions:[]},enabled=true,intercept;
 const service=createSkillTreeService({getState:()=>s,isEnabled:()=>enabled,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(s);fn(draft);intercept?.();guard?.();s=draft;return true;}});
 await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',targetMinutes:60}});await service.dispatch({type:'node.create',data:{id:'locked',targetMinutes:60,prerequisites:[{nodeId:'a'}]}});
 const phase=id=>s.skillTree.nodes.find(n=>n.id===id).activePhaseId;
 const record={sourceId:'x',totalMinutes:30,allocations:[{nodeId:'locked',phaseId:phase('locked'),minutes:30}]};
 const host=draft=>draft.sessions.push({id:'x'}),before=structuredClone(s);
 await assert.rejects(service.recordLearning(record,host),/前置/);assert.deepEqual(s,before);
 await assert.rejects(service.recordLearning({...record,allocations:[{nodeId:'a',phaseId:phase('a'),minutes:40}]},host),/分钟/);assert.deepEqual(s,before);
 await assert.rejects(service.recordLearning({...record,expectedRevision:0},host),/更新/);assert.deepEqual(s,before);
 intercept=()=>{enabled=false;};await assert.rejects(service.recordLearning({...record,allocations:[]},host),/状态已改变/);assert.deepEqual(s,before);
});

test('ordinary unassociated host learning remains available when corrupt skill initialization fails',async()=>{
 let s={skillTree:{revision:0},sessions:[],sp:0};const service=createSkillTreeService({getState:()=>s,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(s);fn(draft);s=draft;return true;}});
 await assert.rejects(service.initialize());await service.recordLearning({sourceId:'plain',totalMinutes:15,allocations:[]},draft=>{draft.sessions.push({id:'plain'});draft.sp++;});assert.equal(s.sessions.length,1);assert.equal(s.sp,1);assert.deepEqual(s.skillTree,{revision:0});
});
test('commit failure preserves state and retry works',async()=>{let s={sp:30};let fail=false;const service=createSkillTreeService({getState:()=>s,commit:async fn=>{const draft=structuredClone(s);fn(draft);if(fail)return false;s=draft;return true;}});await service.initialize();fail=true;await assert.rejects(service.dispatch({type:'tree.create',data:{title:'test'}}));assert.equal(s.skillTree.trees.length,1);fail=false;await service.dispatch({type:'tree.archive',id:s.skillTree.activeTreeId});await service.dispatch({type:'tree.create',data:{title:'test'}});assert.equal(s.skillTree.trees.length,2);});

test('serial dispatch uses fresh state and rejects explicit stale revisions',async()=>{let s={sp:30};let count=0;const service=createSkillTreeService({getState:()=>s,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(s);fn(draft);await new Promise(resolve=>setTimeout(resolve,2));s=draft;count++;return true;}});await service.initialize();const rev=s.skillTree.revision;const commands=[1,2].map(i=>service.dispatch({type:'node.create',data:{id:`n${i}`,targetMinutes:100}},rev));const results=await Promise.allSettled(commands);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(s.skillTree.nodes.length,1);assert.equal(count,2);});
test('guard rejects disable or revision races before synchronous mutation',async()=>{let s={sp:30},enabled=true,intercept=null;const service=createSkillTreeService({getState:()=>s,isEnabled:()=>enabled,commit:async(fn,{guard}={})=>{intercept?.();guard?.();const draft=structuredClone(s);const ret=fn(draft);assert.equal(ret instanceof Promise,false);s=draft;return true;}});await service.initialize();intercept=()=>{enabled=false;};await assert.rejects(service.dispatch({type:'node.create',data:{id:'blocked'}}),/启用/);assert.equal(s.skillTree.nodes.length,0);enabled=true;intercept=()=>{s.skillTree.revision++;};await assert.rejects(service.dispatch({type:'node.create',data:{id:'conflict'}}),/更新/);assert.equal(s.skillTree.nodes.length,0);});
test('SP persistence failure rolls back wallet, claims, histories and notifications; retry once',async()=>{let s={sp:100},fail=false,notifications=0;const service=createSkillTreeService({getState:()=>s,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(s);fn(draft);if(fail)throw new Error('disk');s=draft;return true;}});await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',targetMinutes:108}});await service.dispatch({type:'settings.update',patch:{spCapPercent:100}});service.subscribe(()=>notifications++);const cmd={type:'sp.contribute',nodeId:'a',sp:6,operationId:'op'};const before=structuredClone(s);fail=true;await assert.rejects(service.dispatch(cmd));assert.deepEqual(s,before);assert.equal(notifications,0);fail=false;await service.dispatch(cmd);await service.dispatch(cmd);assert.equal(s.sp,114);assert.equal(s.skillTree.spContributions.length,1);assert.equal(s.skillTree.milestoneClaims.length,2);assert.equal(s.spHistory.length,3);assert.deepEqual(new Set(s.spHistory.map(r=>r.operationId)),new Set(['op']));});
test('initialize rejects corrupt restored state and snapshots are isolated between subscribers',async()=>{let s={sp:30};const service=createSkillTreeService({getState:()=>s,commit:async(fn,options={})=>{options.guard?.();const draft=structuredClone(s);fn(draft);s=draft;return true;}});await service.initialize();service.subscribe(snapshot=>{snapshot.data.trees.length=0;});let observed;service.subscribe(snapshot=>{observed=snapshot;});const snapshot=await service.dispatch({type:'node.create',data:{id:'a'}});assert.equal(observed.data.trees.length,1);assert.equal(snapshot.snapshot.data.trees.length,1);s.skillTree.nodes[0].activePhaseId='bad';await assert.rejects(service.initialize());});

