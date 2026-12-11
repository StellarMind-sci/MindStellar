import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SKILL_TREE_TEMPLATES as templates} from '../modules/skill-tree-templates.mjs';
import {createSkillTreeData, mutateSkillTreeState, validateSkillTreeData, evaluateNode} from '../modules/skill-tree-domain.mjs';
const apply=(s,c)=>mutateSkillTreeState(s,c);

test('explicit named prerequisite courses are enforced for signals and data science',()=>{
 const cs=templates.find(t=>t.id==='builtin-csdiy-cs');
 assert.deepEqual(cs.nodes.find(n=>n.id==='csdiy-27').prerequisites.map(p=>p.nodeId),['csdiy-12','csdiy-4']);
 assert.deepEqual(cs.nodes.find(n=>n.id==='csdiy-84').prerequisites.map(p=>p.nodeId),['csdiy-12']);
});

test('database curriculum avoids the source-documented broken Fall 2019 assignment release',()=>{
 const db=templates[1].nodes.find(n=>n.id==='csdiy-60');
 assert.ok(db.externalLinks.some(l=>l.url==='https://15445.courses.cs.cmu.edu/spring2023/schedule.html'));
 assert.equal(db.externalLinks.some(l=>l.url.includes('fall2019')),false);
});

test('two sourced curricula replace the placeholder and every course has actionable content',()=>{
 assert.deepEqual(templates.map(t=>t.id),['builtin-ossu-cs','builtin-csdiy-cs']);
 assert.deepEqual(templates.map(t=>t.nodes.length),[64,114]);
 for(const t of templates){
  assert.ok(t.nodes.length>=60);assert.ok(t.domains.length>=12);assert.ok(t.routes.length>=5);assert.ok(t.routes.every(r=>!r.title.endsWith('按需选学')));assert.ok(t.routes.some(r=>r.title.startsWith('推荐')));
  for(const n of t.nodes){assert.ok(n.goal.length>40,n.title);assert.ok(n.targetMinutes>0,n.title);assert.ok(n.externalLinks.length,n.title);assert.match(n.goal,/预计投入|估算/);for(const l of n.externalLinks)assert.match(l.url,/^https?:\/\//);}
  const s={sp:58,skillTree:createSkillTreeData()};apply(s,{type:'template.apply',templateId:t.id,mode:'new'});
  assert.equal(validateSkillTreeData(s.skillTree),true);assert.equal(s.sp,58);
  assert.ok(s.skillTree.nodes.some(n=>evaluateNode(s.skillTree,n.id).canLearn));
  assert.deepEqual(s.skillTree.nodes.map(n=>n.externalLinks),t.nodes.map(n=>n.externalLinks));
  assert.equal(new Set(s.skillTree.nodes.map(n=>`${n.position.x},${n.position.y}`)).size,t.nodes.length);
  assert.ok(s.skillTree.routes.every(r=>r.nodeIds.every(id=>s.skillTree.nodes.some(n=>n.id===id))));
  for(const route of t.routes.filter(r=>!r.id.includes('domain-route'))){const seen=new Set();for(const id of route.nodeIds){const node=t.nodes.find(n=>n.id===id);assert.ok(node.prerequisites.every(p=>seen.has(p.nodeId)),route.title+' '+node.title);seen.add(id);}}
 }
});

test('template links survive save, reapply and JSON roundtrip while personal growth stays private',()=>{
 const s={sp:58};apply(s,{type:'tree.create',data:{id:'t'}});
 apply(s,{type:'node.create',data:{id:'n',title:'课程',targetMinutes:60,goal:'完成实验',notes:'私人笔记',externalLinks:[{title:'课程网站',url:'https://example.org/course'}]}});
 apply(s,{type:'learning.allocate',sourceId:'s',manual:true,totalMinutes:20,allocations:[{nodeId:'n',minutes:20}]});
 apply(s,{type:'template.save',title:'课程模板'});const t=s.skillTree.templates[0];
 assert.deepEqual(t.nodes[0].externalLinks,s.skillTree.nodes[0].externalLinks);assert.equal(t.nodes[0].notes,undefined);
 const restored=JSON.parse(JSON.stringify(s));assert.equal(validateSkillTreeData(restored.skillTree),true);
 apply(restored,{type:'template.apply',templateId:t.id});const n=restored.skillTree.nodes.at(-1);
 assert.deepEqual(n.externalLinks,t.nodes[0].externalLinks);assert.equal(evaluateNode(restored.skillTree,n.id).progress,0);assert.equal(n.notes,undefined);assert.equal(restored.sp,58);
 n.externalLinks[0].title='更改副本';assert.equal(restored.skillTree.templates[0].nodes[0].externalLinks[0].title,'课程网站');
 for(const links of [['bad'],[{url:4}],[{url:'https://example.org',script:'bad'}]]){const d=structuredClone(restored.skillTree);d.templates[0].nodes[0].externalLinks=links;assert.throws(()=>validateSkillTreeData(d));}
});

test('appending a curriculum keeps existing geometry and progress and separates new courses',()=>{
 const s={sp:58};apply(s,{type:'tree.create',data:{id:'t'}});apply(s,{type:'node.create',data:{id:'own',title:'个人能力',position:{x:80,y:80},targetMinutes:100}});
 const old=structuredClone(s.skillTree.nodes[0]);apply(s,{type:'template.apply',templateId:templates[0].id});
 assert.deepEqual(s.skillTree.nodes[0],old);
 assert.ok(s.skillTree.nodes.slice(1).every(n=>n.position.x>=old.position.x+300));
 const ids=new Set(s.skillTree.nodes.map(n=>n.id));const maxX=Math.max(...s.skillTree.nodes.map(n=>n.position.x));
 apply(s,{type:'template.apply',templateId:templates[0].id});assert.ok(s.skillTree.nodes.filter(n=>!ids.has(n.id)).every(n=>n.position.x>=maxX+300));
 assert.equal(s.sp,58);assert.equal(validateSkillTreeData(s.skillTree),true);
});
