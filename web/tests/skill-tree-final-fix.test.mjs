import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createSkillTreeKnowledgeAdapter} from '../modules/skill-tree-knowledge.mjs';
for (const background of [false,true]) for (const duringWait of [false,true]) {
 test(`origin cancellation: ${background?'background':'send'} ${duringWait?'durable second wait':'after first'}`,async()=>{
  let state={sp:0,settings:{plugins:Object.fromEntries(['ai-advisor','skill-tree'].map(id=>[id,{status:'installed',enabled:true}]))},aiAdvisor:createAdvisorDefaults()},advisor,stopped=false;
  const source={getState:()=>state,commit:async(fn,{guard}={})=>{guard?.();const d=structuredClone(state);fn(d);if(duringWait&&d.skillTree?.nodes.some(n=>n.id==='second')){await Promise.resolve();advisor.stop();}guard?.();state=d;},refresh:()=>{if(!duringWait&&!stopped&&state.skillTree.nodes.some(n=>n.id==='first')){stopped=true;advisor.stop();}}};
  source.skillTreeService=createSkillTreeService(source);await source.skillTreeService.initialize();state.aiAdvisor.config.model='fixture';state.aiAdvisor.config.autonomy.enabled=true;
  const toolCalls=['first','second'].map(id=>({id,name:'skill_node_create',arguments:{data:{id,targetMinutes:60}}}));let round=0;
  const row={id:'batch',kind:'interval',snapshot:structuredClone(state),toolCalls};
  advisor=createAdvisorService(source,{autoSync:false,transport:{chat:async()=>round++?{text:'done'}:{toolCalls},pollBackground:async()=>[row]}});
  try {await assert.rejects(background?advisor.pollBackground():advisor.send('搭建',[],{autonomous:true}),{name:'AbortError'});assert.deepEqual(state.skillTree.nodes.map(n=>n.id),['first']);assert.equal(state.aiAdvisor.proposals.filter(p=>p.status==='applied').length,1);}finally{advisor.dispose();}
 });
}
for(const partial of [false,true]) test(`recover ${partial?'partial native create':'link failure'} through instructed existing selection after recreation`,async()=>{
 let docs=[],fail=true,linked=[],ensured=[],message;
 const service={readSnapshot:()=>({enabled:true,revision:1,data:{nodes:[{id:'n',references:[]}]}}),atomicCommand:async c=>{if(fail)throw Error('disk');linked.push(c.reference.documentId);}};
 const ws={createSkillDocument:async()=>{const d={id:'doc1'};docs.push(d);if(partial){const e=Error('native persist');e.documentId=d.id;throw e;}return d;},ensureSkillDocument:async id=>ensured.push(id),chooseSkillDocument:async()=>docs[0].id,library:{reference:async id=>({documentId:id})}};
 const make=()=>createSkillTreeKnowledgeAdapter({source:{},skillTree:{service},workspace:async()=>ws,isEnabled:()=>true});
 await assert.rejects(make().createAndLink({nodeId:'n'}),e=>{message=e.message;return true;});assert.match(message,/选择已有资料/);fail=false;await make().selectExisting({nodeId:'n'});assert.equal(docs.length,1);assert.deepEqual(linked,['doc1']);assert.ok(ensured.includes('doc1'));
});
import {proposeAdvisorTool} from '../modules/ai-advisor-domain.mjs';
import {phaseImpact,phaseSummary} from '../modules/skill-tree-projections.mjs';
test('target preview projects reward, remaining capacity and newly eligible successor from same mutation',async()=>{
 let state={sp:30,aiAdvisor:createAdvisorDefaults(),settings:{plugins:Object.fromEntries(['ai-advisor','skill-tree'].map(id=>[id,{status:'installed',enabled:true}]))}};
 const service=createSkillTreeService({getState:()=>state,commit:async fn=>{const d=structuredClone(state);fn(d);state=d;}});await service.initialize();
 await service.dispatch({type:'node.create',data:{id:'a',targetMinutes:600}});await service.dispatch({type:'node.create',data:{id:'b',title:'后继',targetMinutes:60,prerequisites:[{nodeId:'a'}]}});
 await service.dispatch({type:'learning.allocate',sourceId:'learn',totalMinutes:60,allocations:[{nodeId:'a',minutes:60}]});
 const p=proposeAdvisorTool(state,{name:'skill_phase_target',arguments:{nodeId:'a',targetMinutes:60}});
 const impact=phaseImpact(p.before,p.after,'a');assert.equal(impact.before.progress,10);assert.equal(impact.after.progress,100);assert.equal(impact.after.rewardDelta,20);assert.equal(impact.after.remainingSPMinutes,18);assert.deepEqual(impact.after.newEligibility,['后继']);assert.equal(impact.after.retainedEligibility,true);
 await service.atomicCommand(p.command,p.before.revision,'user',()=>{});assert.equal(state.sp,p.after.sp);assert.equal(phaseSummary(state.skillTree,state.skillTree.nodes[0].activePhaseId).progress,100);
});
for (const linkFailsAfterStorage of [false,true]) test(`unsaved recovery survives repeated ensure failures; later link failure ${linkFailsAfterStorage}`,async()=>{
 let creates=0,ensures=0,stored=false,failLink=linkFailsAfterStorage,linked=[];
 const service={readSnapshot:()=>({enabled:true,revision:1,data:{nodes:[{id:'n',references:[]}]}}),atomicCommand:async command=>{if(failLink)throw Error('link storage');linked.push(command.reference.documentId);}};
 const ws={
  createSkillDocument:async()=>{creates++;const error=Error('quota');error.documentId='unsaved';error.recoveryRequiresCurrentPage=true;throw error;},
  ensureSkillDocument:async id=>{assert.equal(id,'unsaved');ensures++;if(!stored)throw Error('quota persists');},
  library:{reference:async id=>({id:'ref',documentId:id})}
 };
 const adapter=createSkillTreeKnowledgeAdapter({source:{},skillTree:{service},workspace:async()=>ws,isEnabled:()=>true});
 const unsaved=error=>{assert.match(error.message,/保持此页面打开/);assert.doesNotMatch(error.message,/资料已保留|选择已有资料/);assert.equal(error.documentId,'unsaved');return true;};
 await assert.rejects(adapter.createAndLink({nodeId:'n'}),unsaved);
 for(let attempt=0;attempt<2;attempt++)await assert.rejects(adapter.createAndLink({nodeId:'n'}),unsaved);
 assert.equal(creates,1);assert.equal(ensures,2);assert.deepEqual(linked,[]);
 stored=true;
 if(linkFailsAfterStorage){await assert.rejects(adapter.createAndLink({nodeId:'n'}),error=>{assert.match(error.message,/选择已有资料/);assert.doesNotMatch(error.message,/保持此页面打开/);return true;});failLink=false;}
 await adapter.createAndLink({nodeId:'n'});assert.equal(creates,1);assert.deepEqual(linked,['unsaved']);
});
