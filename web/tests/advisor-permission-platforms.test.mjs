import test from 'node:test';
import assert from 'node:assert/strict';

// Windows serves web/modules; Android uses both the source bundle and the
// standalone knowledge page's public modules. Exercise each deployed source.
for(const base of ['../modules/','../../mobile/src/modules/','../../mobile/public/modules/']){
 const {normalizeAdvisorData}=await import(base+'ai-advisor-domain.mjs');
 const {setModuleCapability,libraryCapabilityAllowed}=await import(base+'advisor-module-policy.mjs');
 const {executeKnowledgeTool}=await import(base+'knowledge-library-tools.mjs');
 test(base+' preserves explicit grants through load, setting changes and execution',async()=>{
  const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true},'knowledge-base':{status:'installed',enabled:true}}},aiAdvisor:normalizeAdvisorData({config:{capabilities:['information_read'],permissions:{plugins:true}}})};
  let writes=0;
  const options={getState:()=>state,library:{create:async(args,{guard})=>{guard();writes++;return {id:'created'};}}};
  await assert.rejects(executeKnowledgeTool('library_create',{name:'n.md',text:'x'},options),/权限/);
  setModuleCapability(state.aiAdvisor.config,'library_create',true);
  state.aiAdvisor=normalizeAdvisorData(state.aiAdvisor);
  assert.deepEqual(state.aiAdvisor.config.capabilities,['information_read','library_create']);
  await executeKnowledgeTool('library_create',{name:'n.md',text:'x'},options);
  assert.equal(writes,1);
  await assert.rejects(executeKnowledgeTool('library_create',{name:'n.md',text:'x'},{...options,autonomous:true}),/权限/);
  state.aiAdvisor.config.autonomy.enabled=true;
  setModuleCapability(state.aiAdvisor.config,'library_create',true,{autonomous:true});
  await executeKnowledgeTool('library_create',{name:'n.md',text:'x'},{...options,autonomous:true});
  assert.equal(writes,2);
  for(const name of ['library_update','library_format']){
   setModuleCapability(state.aiAdvisor.config,name,true);
   setModuleCapability(state.aiAdvisor.config,name,true,{autonomous:true});
   assert.equal(libraryCapabilityAllowed(state.aiAdvisor.config,name,{autonomous:true}),false);
  }
  state.aiAdvisor.config.permissions.plugins=false;
  state.aiAdvisor=normalizeAdvisorData(state.aiAdvisor);
  await assert.rejects(executeKnowledgeTool('library_create',{name:'n.md',text:'x'},options),/权限/);
  state.aiAdvisor.config.permissions.plugins=true;
  setModuleCapability(state.aiAdvisor.config,'library_create',false);
  state.aiAdvisor=normalizeAdvisorData(state.aiAdvisor);
  assert.equal(state.aiAdvisor.config.autonomy.capabilities.includes('library_create'),false);
  await assert.rejects(executeKnowledgeTool('library_create',{name:'n.md',text:'x'},{...options,autonomous:true}),/权限/);
  assert.equal(writes,2);
 });
}
