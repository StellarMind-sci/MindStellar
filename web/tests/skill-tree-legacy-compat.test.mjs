import test from 'node:test';
import assert from 'node:assert/strict';
import * as domain from '../modules/skill-tree-domain.mjs';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {validateSkillTreeBackup} from '../modules/skill-tree-backup.mjs';
const builtin={branches:[{id:'base',name:'Synthetic base'}],nodes:[{id:'parent',branch:'base',name:'Historical parent',hours:2},{id:'history',branch:'base',name:'Historical child',hours:3,prereqs:['parent'],targets:['Check result']},{id:'unused',hours:9}]};
const fixture=()=>({sp:41,spHistory:[{amount:1}],sessions:[{id:'session',skillNodes:['history'],durationSec:600}],skillTree:{branches:[{id:'custom',name:'Custom domain'}],nodes:[{id:'custom-node',branch:'custom',name:'Custom node',hours:5,targets:['Custom target']},{id:'locked',branch:'custom',name:'Challenge',hours:2,type:'challenge'}]},skillProgress:{history:{hoursAccumulated:1,spInjected:2,manualNotes:'Synthetic note',unlocked:true},'custom-node':{hoursAccumulated:3}}});
test('classification is explicit and backup keeps supported legacy untouched',()=>{
 assert.equal(typeof domain.classifySkillTreeData,'function');
 for(const [value,kind] of [[undefined,'absent'],[fixture().skillTree,'supported-legacy'],[domain.createSkillTreeData(),'valid-new'],[null,'unknown-corrupt'],[{branches:[],nodes:[],version:9},'unknown-corrupt'],[{branches:[],nodes:[{id:'bad',hours:'5'}]},'unknown-corrupt'],[{branches:[],nodes:[],extra:true},'unknown-corrupt']])assert.equal(domain.classifySkillTreeData(value),kind);
 const old=fixture(),before=structuredClone(old);validateSkillTreeBackup(old);assert.deepEqual(old,before);
 const invalid=domain.createSkillTreeData();invalid.extra=true;assert.equal(domain.classifySkillTreeData(invalid),'unknown-corrupt');assert.throws(()=>validateSkillTreeBackup({skillTree:invalid}));
});
test('legacy definition takes precedence and built-in history is complete but archived',()=>{
 const s=fixture(),before=structuredClone(s);domain.migrateSkillTreeState(s,builtin);
 const d=s.skillTree;assert.equal(domain.validateSkillTreeData(d),true);assert.equal(s.sp,41);assert.deepEqual(s.spHistory,before.spHistory);assert.deepEqual(s.sessions,before.sessions);assert.deepEqual(s.skillProgress,before.skillProgress);
 assert.equal(d.nodes.find(n=>n.id==='custom-node').title,'Custom node');assert.equal(d.phases.find(p=>p.nodeId==='custom-node').targetMinutes,300);assert.equal(domain.evaluateNode(d,'custom-node').canLearn,true);
 const h=d.nodes.find(n=>n.id==='history');assert.equal(h.title,'Historical child');assert.equal(h.notes,'Synthetic note');assert.equal(h.archived,true);assert.equal(d.phases.find(p=>p.nodeId===h.id).targetMinutes,180);assert.equal(domain.evaluateNode(d,h.id).spMinutes,36);assert.equal(domain.evaluateNode(d,h.id).actualMinutes,60);assert.equal(domain.evaluateNode(d,h.id).canLearn,false);assert.equal(domain.evaluateNode(d,'locked').canLearn,false);assert.ok(d.nodes.some(n=>n.id==='parent'));assert.ok(!d.nodes.some(n=>n.id==='unused'));assert.equal(d.migration.pendingRepairs.length,0);assert.deepEqual(d.migration.legacySnapshot.tree,before.skillTree);assert.deepEqual(d.migration.legacySnapshot.builtinTree,builtin);assert.deepEqual(h.legacy.targets,['Check result']);
 const migrated=structuredClone(s);domain.migrateSkillTreeState(s,builtin);assert.deepEqual(s,migrated);
});
test('initialize migration is transactional, retryable and idempotent',async()=>{
 let state=fixture(),fail=true,commits=0;const original=structuredClone(state);
 const service=createSkillTreeService({getState:()=>state,commit:async fn=>{commits++;const draft=structuredClone(state);fn(draft);if(fail)return false;state=draft;return true;}},{legacyTreeData:builtin});
 await assert.rejects(service.initialize());assert.equal(commits,1);assert.deepEqual(state,original);fail=false;await service.initialize();const migrated=structuredClone(state);await Promise.all([service.initialize(),service.initialize()]);assert.equal(commits,2);assert.deepEqual(state,migrated);
 state={skillTree:{branches:[],nodes:[],version:9}};await assert.rejects(service.initialize());assert.equal(commits,2);
});

test('archived built-in history retains provable old eligibility without activation',()=>{
 const s=fixture();s.skillProgress.parent={hoursAccumulated:1};domain.migrateSkillTreeState(s,builtin);
 assert.ok(s.skillTree.accessGrants.some(g=>g.nodeId==='history'));
 assert.equal(domain.evaluateNode(s.skillTree,'history').canLearn,false);
 assert.ok(!s.skillTree.accessGrants.some(g=>g.nodeId==='locked'));
});

test('legacy learning targets remain readable in the new phase goal',()=>{
 const s=fixture();domain.migrateSkillTreeState(s,builtin);
 assert.match(s.skillTree.phases.find(p=>p.nodeId==='custom-node').goal,/Custom target/);
});
test('new authority skips persistence and thrown migration persistence retries untouched',async()=>{
 let state={skillTree:domain.createSkillTreeData()},calls=0,throws=true;
 const service=createSkillTreeService({getState:()=>state,commit:async fn=>{calls++;const draft=structuredClone(state);fn(draft);if(throws)throw Error('storage');state=draft;}},{legacyTreeData:builtin});
 await service.initialize();assert.equal(calls,0);state=fixture();const before=structuredClone(state);await assert.rejects(service.initialize(),/storage/);assert.deepEqual(state,before);throws=false;await service.initialize();assert.equal(calls,2);assert.equal(domain.classifySkillTreeData(state.skillTree),'valid-new');
});

test('legacy classifier and backup reject malformed resource entries and unresolvable empty prerequisites',()=>{
 for(const patch of [{resources:['bad']},{resources:[null]},{resources:[{url:3}]},{resources:[{url:'https://example.test',unknown:true}]},{prereqs:['']},{prereqs:['parent','parent']},{layer:1e308},{posX:1e308}]){
  const state={skillTree:{branches:[],nodes:[{id:'synthetic',hours:1,...patch}]}};const before=structuredClone(state);
  assert.equal(domain.classifySkillTreeData(state.skillTree),'unknown-corrupt',JSON.stringify(patch));
  assert.throws(()=>validateSkillTreeBackup(state));assert.throws(()=>domain.migrateSkillTreeState(state));assert.deepEqual(state,before);
 }
});
test('valid resources and recoverable legacy relationships retain the strict new validation contract',()=>{
 for(const prereqs of [['parent'],['synthetic'],['missing']]){
  const state={skillTree:{branches:[],nodes:[{id:'synthetic',hours:1,resources:[{name:'Resource',title:'Reference',url:'https://example.test'}],prereqs},{id:'parent',hours:1}]}};
  const old=structuredClone(state.skillTree);assert.equal(domain.classifySkillTreeData(old),'supported-legacy');validateSkillTreeBackup(state);domain.migrateSkillTreeState(state);
  assert.equal(domain.validateSkillTreeData(state.skillTree),true);assert.deepEqual(state.skillTree.migration.legacySnapshot.tree,old);
  assert.deepEqual(state.skillTree.nodes.find(n=>n.id==='synthetic').externalLinks,old.nodes[0].resources);
  if(prereqs.includes('synthetic')){assert.equal(domain.evaluateNode(state.skillTree,'synthetic').canLearn,false);assert.ok(state.skillTree.migration.pendingRepairs.some(r=>r.nodeId==='synthetic'));}
  if(prereqs.includes('missing'))assert.ok(state.skillTree.migration.pendingRepairs.some(r=>r.nodeId==='missing'&&r.reason==='missing-definition'));
 }
});
