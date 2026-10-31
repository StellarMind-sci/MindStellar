import test from 'node:test';import assert from 'node:assert/strict';
import {initializeNativeKnowledgeFiles} from '../modules/knowledge-native-workspace.mjs';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createSkillTreeKnowledgeAdapter} from '../modules/skill-tree-knowledge.mjs';
for(const failure of ['persist','refresh','render'])test(`I4 recreated native post-create ${failure} retains stable ID for link retry`,async t=>{
 const oldFetch=globalThis.fetch,oldDocument=globalThis.document;t.after(()=>{globalThis.fetch=oldFetch;globalThis.document=oldDocument;});globalThis.document={getElementById:()=>null};
 let mode='',saves=0,created=false,state={sp:0};const docs=[],records=new Map();
 globalThis.fetch=async url=>{const action=String(url).split('/api/knowledge/')[1];let data;if(action==='session')return Response.json({csrfToken:'test',capabilities:{knowledgeFilesystem:true}});if(action==='root/status')data={rootPath:'TEST_ONLY',mounts:[]};else if(action==='file/save'){saves++;created=true;data={fingerprint:'v1'};}else if(action==='tree/list'){if(mode==='refresh')throw Error('mock refresh failed');data={rootPath:'TEST_ONLY',mounts:[],entries:created?[{id:'root:成果.md',name:'成果.md',kind:'file',parentId:null,locator:{mountId:'root',relativePath:'成果.md'},modified:1,size:0}]:[]};}else if(action==='file/read')data={text:'',fingerprint:'v1'};else throw Error(action);return Response.json({ok:true,data});};
 const persist=async d=>{if(mode==='persist')throw Error('mock persistence failed');records.set(d.id,structuredClone({...d,revision:1}));};
 const native=initializeNativeKnowledgeFiles({docs,current:()=>docs[0],tree:()=>({setRootPath(){},render(){},restoreMetadata(){},getMetadata:()=>({folders:[]})}),persist,render:async()=>{if(mode==='render')throw Error('mock render failed');},select(){},toast(){},media:new Map(),handles:new Map()});await native.initialize();
 const skill=createSkillTreeService({getState:()=>state,commit:async fn=>{const d=structuredClone(state);fn(d);state=d;return true;}});await skill.initialize();await skill.dispatch({type:'node.create',data:{id:'a'}});
 const adapter=createSkillTreeKnowledgeAdapter({source:{getState:()=>state},skillTree:{service:skill},isEnabled:()=>true,workspace:async()=>({createSkillDocument:()=>native.createNote('成果.md'),ensureSkillDocument:async id=>{if(!records.has(id))await persist(docs.find(d=>d.id===id));await native.refresh({force:true});},library:{reference:async id=>{assert.ok(records.get(id));return {id:'ref',docId:id,kind:'knowledge-document',name:'成果.md'};}}})});
 mode=failure;await assert.rejects(adapter.createAndLink({nodeId:'a'}),error=>!!error.documentId);const id=docs[0].id;assert.equal(saves,1);assert.equal(state.skillTree.nodes[0].references.length,0);
 mode='';
 // Recreate from persisted catalog only: an initial persist failure has no durable random ID.
 const reopenedDocs=[...records.values()].map(d=>structuredClone(d));
 const reopened=initializeNativeKnowledgeFiles({docs:reopenedDocs,current:()=>reopenedDocs[0],tree:()=>({setRootPath(){},render(){},restoreMetadata(){},getMetadata:()=>({folders:[]})}),persist,render:async()=>{},select(){},toast(){},media:new Map(),handles:new Map()});
 await reopened.initialize();
 const recovered=reopenedDocs.find(d=>d.nativeLocation?.relativePath==='成果.md');assert.ok(recovered);
 if(failure!=='persist')assert.equal(recovered.id,id);
 assert.equal(reopenedDocs.length,1);
 const replacement=createSkillTreeKnowledgeAdapter({source:{getState:()=>state},skillTree:{service:skill},isEnabled:()=>true,workspace:async()=>({
  chooseSkillDocument:async()=>{assert.ok(records.has(recovered.id));return recovered.id;},
  ensureSkillDocument:async()=>reopened.refresh({force:true}),
  library:{reference:async id=>({id:'ref',documentId:id,title:'成果.md'})}
 })});
 await replacement.selectExisting({nodeId:'a'});
 assert.equal(saves,1);assert.equal(state.skillTree.nodes[0].references[0].documentId,recovered.id);assert.ok(records.has(recovered.id));
});
