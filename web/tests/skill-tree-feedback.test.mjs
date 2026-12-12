import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutSkillGraph} from '../modules/skill-tree-layout.mjs';
import {migrateSkillTreeState,mutateSkillTreeState} from '../modules/skill-tree-domain.mjs';
import {retireUntouchedLegacyTree} from '../modules/skill-tree-retirement.mjs';
import {githubProjectNode,normalizeGitHubProject,searchLocalSkillNodes} from '../modules/github-projects.mjs';
import {searchGitHubProjects,readGitHubProject} from '../server/github-projects.mjs';
import {BUILTIN_SKILL_TREE_TEMPLATES} from '../modules/skill-tree-templates.mjs';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
test('wide independent roots wrap to four columns and descendants stay below every parent',()=>{
 const nodes=Array.from({length:17},(_,i)=>({id:'n'+String(i).padStart(2,'0'),prerequisites:[]}));
 nodes.push({id:'z',prerequisites:[{nodeId:'n00'},{nodeId:'n16'}]});
 const {positions:p}=layoutSkillGraph(nodes);
 assert.ok(Math.max(...Object.values(p).map(p=>p.x))<=850);
 assert.ok(p.z.y>p.n16.y+140);
 assert.equal(new Set(Object.values(p).map(p=>`${p.x},${p.y}`)).size,nodes.length);
});
const legacy=[{id:'old',name:'旧默认',hours:1}];
for(const template of BUILTIN_SKILL_TREE_TEMPLATES)test(`migration reuses a single existing ${template.id} curriculum while adding the missing one atomically`,async()=>{
 let state={sessions:[{id:'history',skillNodes:['old'],durationSec:600}],skillProgress:{old:{hoursAccumulated:1,manualNotes:'保留学习笔记'}}};
 migrateSkillTreeState(state,legacy);
 mutateSkillTreeState(state,{type:'template.apply',mode:'append',treeId:state.skillTree.activeTreeId,templateId:template.id});
 const before=structuredClone(state),existingTree=state.skillTree.activeTreeId;
 let rejectSave=true;
 const api={getState:()=>state,commit:async fn=>{const draft=structuredClone(state);fn(draft);if(rejectSave)return false;state=draft;return true;}};
 const service=createSkillTreeService(api,{legacyTreeData:legacy});
 await assert.rejects(service.initialize(),/保存失败/);assert.deepEqual(state,before);
 rejectSave=false;await service.initialize();
 assert.equal(state.skillTree.trees.filter(t=>!t.archived).length,2);
 assert.equal(state.skillTree.trees.find(t=>t.id===existingTree).archived,false);
 for(const key of ['nodes','phases','allocations','learningSources','spContributions','calibrations','accessGrants']){
  const ids=new Set(before.skillTree[key].map(r=>r.id));assert.deepEqual(state.skillTree[key].filter(r=>ids.has(r.id)),before.skillTree[key],key);
 }
 assert.deepEqual(state.sessions,before.sessions);assert.deepEqual(state.skillProgress,before.skillProgress);
 const saved=structuredClone(state);await createSkillTreeService(api,{legacyTreeData:legacy}).initialize();assert.deepEqual(state,saved);
});
test('default replacement persists exactly two curricula and each rendered layout is bounded and topological',async()=>{
 let state={};const source={getState:()=>state,commit:async fn=>{const d=structuredClone(state);fn(d);state=JSON.parse(JSON.stringify(d));}};
 await createSkillTreeService(source,{legacyTreeData:legacy}).initialize();const before=structuredClone(state);await createSkillTreeService(source,{legacyTreeData:legacy}).initialize();assert.deepEqual(state,before);
 assert.equal(state.skillTree.trees.filter(t=>!t.archived).length,2);
 for(const template of BUILTIN_SKILL_TREE_TEMPLATES){const p=layoutSkillGraph(template.nodes,template.domains).positions;assert.ok(Math.max(...Object.values(p).map(p=>p.x))<=850);for(const n of template.nodes)for(const parent of n.prerequisites)assert.ok(p[n.id].y>p[parent.nodeId].y+140);}
});
test('one-time tree archival preserves manual notes, layouts, learning and existing curricula without duplicates',()=>{
 const state={sessions:[{skillNodes:['old'],log:'历史记录'}],skillProgress:{old:{actualHours:1,manualNotes:'我的笔记'}}};migrateSkillTreeState(state,legacy);
 state.skillTree.nodes[0].notes='保留手工笔记';state.skillTree.viewState.layouts={'tree:legacy-personal':{old:{x:123,y:456}}};
 for(const template of BUILTIN_SKILL_TREE_TEMPLATES)mutateSkillTreeState(state,{type:'template.apply',mode:'new',templateId:template.id});
 const reused=state.skillTree.trees.slice(1).map(t=>t.id);state.skillTree.trees[1].title='我重新命名的课程';
 mutateSkillTreeState(state,{type:'template.apply',mode:'new',templateId:BUILTIN_SKILL_TREE_TEMPLATES[0].id});
 const before=structuredClone(state);assert.equal(retireUntouchedLegacyTree(state,legacy),true);
 assert.deepEqual(state.skillTree.trees.filter(t=>!t.archived).map(t=>t.id),reused);assert.equal(state.skillTree.trees.length,before.skillTree.trees.length);
 for(const key of ['nodes','domains','routes','phases','allocations','learningSources','spContributions','calibrations','milestoneClaims','accessGrants'])assert.deepEqual(state.skillTree[key],before.skillTree[key],key);
 assert.deepEqual(state.sessions,before.sessions);assert.deepEqual(state.skillTree.viewState.layouts,before.skillTree.viewState.layouts);assert.deepEqual(state.skillTree.migration.legacySnapshot,before.skillTree.migration.legacySnapshot);
 mutateSkillTreeState(state,{type:'tree.create',data:{title:'后来创建的项目树'}});const after=structuredClone(state);assert.equal(retireUntouchedLegacyTree(state,legacy),false);assert.deepEqual(state,after);
});
test('repository node uses validated public URL and local search excludes archived nodes',()=>{
 assert.throws(()=>normalizeGitHubProject({fullName:'../../secret'}));
 assert.equal(githubProjectNode({fullName:'ossu/computer-science',url:'https://evil.test'},'mine').data.externalLinks[0].url,'https://github.com/ossu/computer-science');
 assert.equal(searchLocalSkillNodes({nodes:[{title:'CS',id:'1'},{title:'CS',archived:true}],trees:[],domains:[]},'cs').length,1);
});
test('GitHub transport bounds results, constrains destinations and rejects redirects/oversize failures',async()=>{
 const urls=[],fetchImpl=async(url,options)=>{urls.push(url);assert.equal(options.redirect,'error');return new Response(JSON.stringify({items:[{full_name:'ossu/computer-science',private:false}]}));};
 assert.equal((await searchGitHubProjects('CS',{fetchImpl})).items.length,1);assert.ok(urls[0].startsWith('https://api.github.com/search/repositories?'));
 await assert.rejects(readGitHubProject('../evil',{fetchImpl}));
 await assert.rejects(searchGitHubProjects('cs',{fetchImpl:async()=>new Response('x'.repeat(512001))}),/稍后重试/);
});
test('repository reading paginates text and directories, rejects escaped paths and honors cancellation',async()=>{
 const metadata={full_name:'ossu/computer-science'},fetchImpl=async url=>new Response(url.endsWith('/readme')?'a'.repeat(30000):url.includes('/contents/')?JSON.stringify({type:'file',encoding:'base64',content:Buffer.from('hello world').toString('base64')}):JSON.stringify(metadata));
 const first=await readGitHubProject('ossu/computer-science',{fetchImpl});assert.equal(first.nextOffset,24000);assert.equal(first.totalChars,30000);assert.equal(first.truncated,true);
 const next=await readGitHubProject('ossu/computer-science',{fetchImpl,offset:24000});assert.equal(next.readme.length,6000);assert.equal(next.nextOffset,null);
 assert.equal((await readGitHubProject('ossu/computer-science',{fetchImpl,path:'docs/test.md',offset:6})).content,'world');
 for(const path of ['../secret','https://evil','a\\b','/tmp','a/./b'])await assert.rejects(readGitHubProject('ossu/computer-science',{fetchImpl,path}));
 const controller=new AbortController();controller.abort();await assert.rejects(readGitHubProject('ossu/computer-science',{fetchImpl,signal:controller.signal}),{name:'AbortError'});
 const directory=await readGitHubProject('ossu/computer-science',{path:'',fetchImpl:async url=>new Response(JSON.stringify(url.includes('/contents/')?Array.from({length:201},(_,i)=>({name:'f'+i,path:'docs/f'+i,type:'file'})):metadata))});assert.equal(directory.nextOffset,200);assert.equal(directory.entries.length,200);
});
