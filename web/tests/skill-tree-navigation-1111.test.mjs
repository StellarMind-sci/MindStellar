import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeData,mutateSkillTreeState} from '../modules/skill-tree-domain.mjs';
import {BUILTIN_SKILL_TREE_TEMPLATES} from '../modules/skill-tree-templates.mjs';
import {projectSkillNavigation} from '../modules/skill-tree-projections.mjs';

export function oldCurriculumFixture(){
 const original=BUILTIN_SKILL_TREE_TEMPLATES.find(t=>t.id==='builtin-csdiy-cs'),template=structuredClone(original);template.id='old-csdiy-fixture';
 template.routes.push(...template.domains.map((g,i)=>({id:'old-domain-route-'+i,title:g.title+' · 按需选学',nodeIds:template.nodes.filter(n=>n.domainId===g.id).map(n=>n.id)})));
 const state={sp:0,skillTree:createSkillTreeData()};state.skillTree.templates.push(template);mutateSkillTreeState(state,{type:'template.apply',templateId:template.id,mode:'new'});return state;
}
test('known legacy generated optional routes project into topics without rewriting data or hiding user routes',()=>{
 const state=oldCurriculumFixture(),d=state.skillTree,originalOptional=d.routes.find(r=>r.title.endsWith('按需选学'));
 mutateSkillTreeState(state,{type:'route.create',data:{title:originalOptional.title,nodeIds:[...originalOptional.nodeIds]}});
 const user=state.skillTree.routes.at(-1),before=JSON.stringify(state.skillTree),nav=projectSkillNavigation(state.skillTree);
 assert.equal(nav.groupedRoutes.length,state.skillTree.domains.length);assert.ok(nav.routes.some(r=>r.id===user.id),'same-title user route is retained');assert.ok(nav.routes.some(r=>r.title.startsWith('推荐')));assert.ok(nav.routes.some(r=>r.title.startsWith('方向')));assert.equal(JSON.stringify(state.skillTree),before);
 const original=state.skillTree.routes.find(r=>r.id===originalOptional.id);original.title='我的专题路线';assert.ok(projectSkillNavigation(state.skillTree).routes.some(r=>r.id===original.id),'user renamed generated route stays a route');
});
test('an unrelated route suffix alone never groups a personal route into a topic',()=>{
 const state={sp:0,skillTree:createSkillTreeData()};for(const c of [{type:'tree.create',data:{id:'tree',title:'个人'}},{type:'domain.create',data:{id:'topic',title:'数学'}},{type:'node.create',data:{id:'node',domainId:'topic',title:'自定义节点'}},{type:'route.create',data:{id:'personal',title:'数学 · 按需选学',nodeIds:['node']}}])mutateSkillTreeState(state,c);
 assert.deepEqual(projectSkillNavigation(state.skillTree).routes.map(r=>r.id),['personal']);assert.equal(projectSkillNavigation(state.skillTree).groupedRoutes.length,0);
});
