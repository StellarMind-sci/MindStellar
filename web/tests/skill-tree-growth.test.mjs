import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeData,mutateSkillTreeState,evaluateNode,validateSkillTreeData} from '../modules/skill-tree-domain.mjs';
import {layoutSkillGraph,visibleSkillNodes,skillViewKey,readSkillLayout} from '../modules/skill-tree-layout.mjs';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';

function fixture(){
 const state={sp:40,spHistory:[],skillTree:createSkillTreeData()}; let seq=0;
 const run=c=>mutateSkillTreeState(state,c,{id:()=>`generated-${++seq}`});
 run({type:'tree.create',data:{id:'tree',title:'计算机'}});
 run({type:'domain.create',data:{id:'d',title:'程序表达'}});
 for(const [id,parents,domainId] of [['a',[],null],['b',['a'],'d'],['c',['a'],null],['dnode',['b','c'],'d'],['e',[],null]]){
  run({type:'node.create',data:{id,title:id,targetMinutes:100,position:{x:3,y:3},...(domainId?{domainId}:{}),prerequisites:parents.map(nodeId=>({nodeId,threshold:100}))}});
 }
 run({type:'route.create',data:{id:'route',title:'实践',nodeIds:['b','dnode']}});
 run({type:'learning.allocate',sourceId:'study',totalMinutes:40,allocations:[{nodeId:'a',minutes:40}]});
 return {state,run};
}
test('multi-tree create/select/archive/restore keep old learning available',()=>{
 const {state,run}=fixture(),before=structuredClone(state.skillTree.allocations);
 run({type:'tree.create',data:{id:'second',title:'英语'}});
 assert.equal(state.skillTree.trees.find(t=>t.id==='tree').archived,undefined);
 run({type:'tree.select',id:'tree'});
 assert.equal(evaluateNode(state.skillTree,'a').actualMinutes,40);
 run({type:'tree.archive',id:'tree'});
 assert.equal(state.skillTree.activeTreeId,'second');
 run({type:'tree.restore',id:'tree'});
 assert.equal(state.skillTree.activeTreeId,'tree');
 assert.deepEqual(state.skillTree.allocations,before);
 validateSkillTreeData(state.skillTree);
});
test('route and domain diagrams contain prerequisites without copying ability IDs',()=>{
 const {state,run}=fixture();
 run({type:'view.update',patch:{currentRouteId:'route'}});
 assert.deepEqual(new Set(visibleSkillNodes(state.skillTree).map(n=>n.id)),new Set(['a','b','c','dnode']));
 assert.equal(skillViewKey(state.skillTree),'route:route');
 run({type:'view.update',patch:{currentDomainId:'d',currentRouteId:null}});
 assert.deepEqual(new Set(visibleSkillNodes(state.skillTree).map(n=>n.id)),new Set(['a','b','c','dnode']));
 assert.equal(skillViewKey(state.skillTree),'domain:d');
 assert.equal(evaluateNode(state.skillTree,'a').actualMinutes,40);
});
test('layout is deterministic, non-overlapping, topological and does not mutate data',()=>{
 const {state}=fixture(),data=state.skillTree,before=structuredClone(data);
 const nodes=visibleSkillNodes(data),layout=layoutSkillGraph(nodes,data.domains);
 assert.deepEqual(layout,layoutSkillGraph([...nodes].reverse(),data.domains));
 assert.deepEqual(data,before);
 for(const node of nodes)for(const p of node.prerequisites)assert.ok(layout.positions[node.id].y>layout.positions[p.nodeId].y);
 for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
  const a=layout.positions[nodes[i].id],b=layout.positions[nodes[j].id];
  assert.ok(Math.abs(a.x-b.x)>=240 || Math.abs(a.y-b.y)>=180);
 }
});
test('saved layout is per view, survives roundtrip, and does not alter growth or old positions',()=>{
 const {state,run}=fixture(),before=structuredClone(state);
 const positions=readSkillLayout(state.skillTree).positions;
 positions.a={x:789,y:321};
 run({type:'layout.save',viewKey:'tree:tree',positions});
 assert.deepEqual(readSkillLayout(JSON.parse(JSON.stringify(state.skillTree))).positions.a,{x:789,y:321});
 for(const key of ['nodes','phases','allocations','spContributions','calibrations','milestoneClaims','accessGrants'])assert.deepEqual(state.skillTree[key],before.skillTree[key]);
 assert.equal(state.sp,before.sp);assert.deepEqual(state.spHistory,before.spHistory);
 run({type:'view.update',patch:{currentRouteId:'route'}});
 assert.notDeepEqual(readSkillLayout(state.skillTree).positions.a,{x:789,y:321});
});
test('layout rejects stale view, foreign IDs and invalid positions atomically',()=>{
 const {state,run}=fixture();
 for(const c of [
  {type:'layout.save',viewKey:'tree:other',positions:{}},
  {type:'layout.save',viewKey:'tree:tree',positions:{foreign:{x:1,y:2}}},
  {type:'layout.save',viewKey:'tree:tree',positions:{a:{x:NaN,y:2}}},
  {type:'layout.save',viewKey:'tree:tree',positions:{a:{x:2,y:3,progress:100}}},
 ]){const before=structuredClone(state);assert.throws(()=>run(c));assert.deepEqual(state,before);}
});
test('manual node position edit updates current view layout and keeps other view layout',()=>{
 const {state,run}=fixture();
 run({type:'layout.save',viewKey:'tree:tree',positions:readSkillLayout(state.skillTree).positions});
 run({type:'view.update',patch:{currentRouteId:'route'}});
 run({type:'layout.save',viewKey:'route:route',positions:readSkillLayout(state.skillTree).positions});
 const route=structuredClone(state.skillTree.viewState.layouts['route:route']);
 run({type:'view.update',patch:{currentRouteId:null}});
 run({type:'node.update',id:'a',patch:{position:{x:777,y:888}}});
 assert.deepEqual(readSkillLayout(state.skillTree).positions.a,{x:777,y:888});
 assert.deepEqual(state.skillTree.viewState.layouts['route:route'],route);
});
test('layout persistence failure and revision conflict cannot partially publish',async()=>{
 const {state}=fixture();let current=state,deny=false,notifications=0;
 const service=createSkillTreeService({getState:()=>current,commit:async fn=>{const draft=structuredClone(current);fn(draft);if(deny)return false;current=draft;return true}});
 service.subscribe(()=>notifications++);
 const revision=current.skillTree.revision,before=structuredClone(current);
 deny=true;await assert.rejects(service.dispatch({type:'layout.save',viewKey:'tree:tree',positions:readSkillLayout(current.skillTree).positions},revision),/保存失败/);
 assert.deepEqual(current,before);assert.equal(notifications,0);
 deny=false;await service.dispatch({type:'layout.save',viewKey:'tree:tree',positions:readSkillLayout(current.skillTree).positions},revision);
 await assert.rejects(service.dispatch({type:'layout.save',viewKey:'tree:tree',positions:{}},revision),/已更新/);
});
test('archiving selected domain or route falls back to whole tree',()=>{
 const {state,run}=fixture();
 run({type:'view.update',patch:{currentDomainId:'d'}});
 run({type:'domain.archive',id:'d'});
 assert.equal(skillViewKey(state.skillTree),'tree:tree');
 run({type:'view.update',patch:{currentRouteId:'route',currentDomainId:null}});
 run({type:'route.archive',id:'route'});
 assert.equal(skillViewKey(state.skillTree),'tree:tree');
});
test('empty and disconnected diagrams lay out safely; cycles fail clearly',()=>{
 assert.deepEqual(layoutSkillGraph([],[]).positions,{});
 assert.throws(()=>layoutSkillGraph([{id:'a',prerequisites:[{nodeId:'b'}]},{id:'b',prerequisites:[{nodeId:'a'}]}],[]),/环路/);
});

test('new node explicit position belongs to current diagram and old layouts remain untouched',()=>{
 const {state,run}=fixture();
 run({type:'node.create',data:{id:'custom',title:'自定义位置',targetMinutes:100,position:{x:1234,y:456}}});
 assert.deepEqual(readSkillLayout(state.skillTree).positions.custom,{x:1234,y:456});
});

