import test from 'node:test';import assert from 'node:assert/strict';
import {libraryCapabilityAllowed,libraryReadAllowed,setModuleCapability,LIBRARY_CAPABILITY_NAMES} from '../modules/advisor-module-policy.mjs';
import {normalizeAdvisorData,readAdvisorContext} from '../modules/ai-advisor-domain.mjs';
import {createBackgroundWorker} from '../modules/ai-advisor-background.mjs';
import {executeKnowledgeTool} from '../modules/knowledge-library-tools.mjs';
const state=()=>({settings:{plugins:{'knowledge-base':{status:'installed',enabled:true},'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:{config:{permissions:{plugins:true},capabilities:[],autonomy:{enabled:false,capabilities:[]}}}});
test('explicit empty capability lists deny library access before and after repeated migration',()=>{
 const s=state();assert.equal(libraryReadAllowed(s.aiAdvisor.config),false);
 const migrated=normalizeAdvisorData(s.aiAdvisor);assert.equal(migrated.config.libraryPermissionsVersion,1);assert.deepEqual(migrated.config.capabilities,[]);
 setModuleCapability(migrated.config,'library_read',false);
 const reopened=normalizeAdvisorData(migrated);assert.equal(libraryReadAllowed(reopened.config),false);assert.equal(reopened.config.capabilities.includes('library_read'),false);
});

test('only a legacy global plugin grant without a capability list can inherit library access',()=>{
 assert.equal(libraryReadAllowed(normalizeAdvisorData({}).config),false);
 for(const permissions of [undefined,{}, {plugins:false},{plugins:true}]){
  const raw={permissions}, expected=permissions?.plugins===true;
  const normalized=normalizeAdvisorData({config:raw}).config;
  for(const name of LIBRARY_CAPABILITY_NAMES){
   assert.equal(libraryCapabilityAllowed(raw,name),expected);
   assert.equal(libraryCapabilityAllowed(normalized,name),expected);
   assert.equal(libraryCapabilityAllowed(normalizeAdvisorData({config:normalized}).config,name),expected);
   assert.equal(libraryCapabilityAllowed(normalized,name,{autonomous:true}),false);
  }
 }
 for(const capabilities of [[],['information_read'],null]){
  const raw={capabilities,permissions:{plugins:true}};
  const normalized=normalizeAdvisorData({config:raw}).config;
  assert.deepEqual(normalized.capabilities,capabilities??[]);
  assert.equal(libraryReadAllowed(raw),false);
 }
 // A versioned config with a missing list is incomplete, not a legacy grant.
 assert.equal(libraryReadAllowed({libraryPermissionsVersion:1,permissions:{plugins:true}}),false);
});

test('enabling one capability cannot grant siblings or bypass an explicit global denial',()=>{
 for(const plugins of [false,true]){
  const config={capabilities:['information_read'],permissions:{plugins}};
  setModuleCapability(config,'library_create',true);
  assert.deepEqual(config.capabilities,['information_read','library_create']);
  assert.equal(libraryCapabilityAllowed(config,'library_create'),plugins);
  assert.equal(libraryCapabilityAllowed(config,'library_delete'),false);
  assert.deepEqual(normalizeAdvisorData({config}).config.capabilities,config.capabilities);
 }
 const config={permissions:{plugins:false}};
 setModuleCapability(config,'library_read',true);
 assert.deepEqual(config.capabilities,['library_read']);
 assert.equal(config.permissions.plugins,false);
});

test('persisted v1 grants are preserved without guessing whether they were manually enabled',()=>{
 const config={libraryPermissionsVersion:1,permissions:{plugins:true},capabilities:['information_read',...LIBRARY_CAPABILITY_NAMES]};
 assert.deepEqual(normalizeAdvisorData({config}).config.capabilities,config.capabilities);
 setModuleCapability(config,'library_delete',false);
 assert.deepEqual(normalizeAdvisorData({config}).config.capabilities,['information_read',...LIBRARY_CAPABILITY_NAMES.filter(x=>x!=='library_delete')]);
});

test('raw saved denials stop actual library operations even without a version marker',async()=>{
 for(const capabilities of [[],['information_read']]){
  const s=state();s.aiAdvisor.config.capabilities=capabilities;let writes=0;
  await assert.rejects(executeKnowledgeTool('library_create',{name:'n.md',text:'x'},{library:{create:async()=>writes++},getState:()=>s}),/权限/);
  assert.equal(writes,0);
 }
});
test('revoking a capability also revokes its autonomous permission and preserves unrelated config',()=>{
 const c={...state().aiAdvisor.config,advisorName:'伙伴'};setModuleCapability(c,'library_create',true);c.autonomy.enabled=true;setModuleCapability(c,'library_create',true,{autonomous:true});
 assert.equal(libraryCapabilityAllowed(c,'library_create',{autonomous:true}),true);setModuleCapability(c,'library_create',false);
 assert.equal(libraryCapabilityAllowed(c,'library_create'),false);assert.equal(c.autonomy.capabilities.includes('library_create'),false);assert.equal(c.advisorName,'伙伴');
});
test('the actual library mutation rejects a disabled tool before touching storage',async()=>{
 const s=state();setModuleCapability(s.aiAdvisor.config,'library_create',false);let writes=0;
 await assert.rejects(executeKnowledgeTool('library_create',{name:'n.md',text:'x'},{library:{create:async()=>writes++},getState:()=>s}),/权限/);assert.equal(writes,0);
});
test('autonomous execution requires its own grant and proposals always retain review',async()=>{
 const s=state();setModuleCapability(s.aiAdvisor.config,'library_create',true);let writes=0;
 await assert.rejects(executeKnowledgeTool('library_create',{name:'n.md',text:'x'},{library:{create:async()=>writes++},getState:()=>s,autonomous:true}),/权限|确认/);assert.equal(writes,0);
 s.aiAdvisor.config.autonomy.enabled=true;setModuleCapability(s.aiAdvisor.config,'library_update',true,{autonomous:true});assert.equal(libraryCapabilityAllowed(s.aiAdvisor.config,'library_update',{autonomous:true}),false);
});

test('revoked module reads exclude legacy data and history from background snapshots after normalization',()=>{
 const s=state();s.settings.plugins['skill-tree']={status:'installed',enabled:true};s.aiAdvisor=normalizeAdvisorData(s.aiAdvisor);
 s.pluginData={'skill-tree':{nodes:[{id:'legacy',name:'PRIVATE_SKILL'}]},'knowledge-base':{cards:[{id:'card',front:'PRIVATE_LIBRARY'}]}};
 s.aiAdvisor.messages=['skill-tree','knowledge-base'].map(id=>({role:'assistant',text:'PRIVATE_'+id,contextCategories:['plugins'],contextPluginIds:[id]}));
 setModuleCapability(s.aiAdvisor.config,'skill_node_read',false);setModuleCapability(s.aiAdvisor.config,'library_read',false);
 assert.ok(!JSON.stringify(readAdvisorContext(s)).includes('PRIVATE_'));
 const worker=createBackgroundWorker(),snapshot=worker.snapshot({state:s,enabled:true});
 assert.equal(snapshot.state.aiAdvisor.config.libraryPermissionsVersion,1);
 assert.equal(snapshot.state.aiAdvisor.messages.length,0);
 assert.equal(normalizeAdvisorData(snapshot.state.aiAdvisor).config.capabilities.includes('library_read'),false);
 assert.ok(!JSON.stringify(worker.messages(snapshot,{prompt:'review'})).includes('PRIVATE_'));
});
