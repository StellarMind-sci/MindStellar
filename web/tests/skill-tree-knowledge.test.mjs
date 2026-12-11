import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createKnowledgeLibrary} from '../modules/knowledge-library.mjs';
const M=await import('../modules/skill-tree-knowledge.mjs').catch(()=>({}));
async function setup(){
 let state={sp:9},fail=false,enabled=true,creates=0,intercept,createFailure=false;
 const source={getState:()=>state,commit:async(fn,{guard}={})=>{intercept?.();guard?.();const draft=structuredClone(state);fn(draft);if(fail)throw Error('disk');guard?.();state=draft;return true;}};
 const service=createSkillTreeService(source);await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',title:'能力'}});
 const records=new Map();const library=createKnowledgeLibrary({store:{list:async()=>[...records.values()],get:async id=>records.get(id),add:async d=>records.set(d.id,structuredClone(d)),update:async(id,revision,fn)=>{const d=fn(structuredClone(records.get(id)));d.revision=revision+1;records.set(id,d);return d;}}});
 const workspace={library,chooseSkillDocument:async()=>[...records.keys()][0],createSkillDocument:async()=>{creates++;const d=await library.create({name:'成果.md',text:'旧正文'});if(createFailure){const error=Error('durability');error.documentId=d.id;throw error;}return d;}};
 assert.equal(typeof M.createSkillTreeKnowledgeAdapter,'function');
 const adapter=M.createSkillTreeKnowledgeAdapter({source,skillTree:{service},workspace:async()=>workspace,isEnabled:()=>enabled});
 return {adapter,service,library,records,get state(){return state;},get creates(){return creates;},fail:v=>fail=v,enable:v=>enabled=v,intercept:fn=>intercept=fn,createFailure:v=>createFailure=v};
}
test('optional association uses durable stable ID; failed link retry creates once, rename/delete/unlink preserve source',async()=>{
 const x=await setup();assert.deepEqual(x.state.skillTree.nodes[0].references,[]);x.fail(true);
 await assert.rejects(x.adapter.createAndLink({nodeId:'a'}));assert.equal(x.creates,1);assert.equal(x.records.size,1);assert.equal(x.state.skillTree.nodes[0].references.length,0);
 x.fail(false);await x.adapter.createAndLink({nodeId:'a'});assert.equal(x.creates,1);
 const ref=x.state.skillTree.nodes[0].references[0],id=ref.documentId;
 await x.library.update(id,1,{name:'改名.md'});assert.equal((await x.adapter.listReferences({nodeId:'a'}))[0].name,'改名.md');
 await x.adapter.removeReference({nodeId:'a',referenceId:ref.id});assert.ok(await x.library.get(id));
 await x.adapter.selectExisting({nodeId:'a'});await x.library.remove(id,2);
 assert.equal((await x.adapter.listReferences({nodeId:'a'}))[0].invalid,true);assert.equal(x.state.skillTree.nodes[0].references[0].documentId,id);
 x.enable(false);await assert.rejects(x.adapter.selectExisting({nodeId:'a'}),/启用/);
});
test('workspace durability failure returns created ID and retry does not create again',async()=>{
 const x=await setup();x.createFailure(true);await assert.rejects(x.adapter.createAndLink({nodeId:'a'}),error=>!!error.documentId);assert.equal(x.creates,1);assert.equal(x.state.skillTree.nodes[0].references.length,0);x.createFailure(false);await x.adapter.createAndLink({nodeId:'a'});assert.equal(x.creates,1);assert.equal(x.state.skillTree.nodes[0].references[0].documentId,[...x.records.keys()][0]);
});
test('double activation shares one create and one link',async()=>{const x=await setup();await Promise.all([x.adapter.createAndLink({nodeId:'a'}),x.adapter.createAndLink({nodeId:'a'})]);assert.equal(x.creates,1);assert.equal(x.state.skillTree.nodes[0].references.length,1);});
test('knowledge revocation at durable commit refuses link and retry retains document',async()=>{
 const x=await setup();x.intercept(()=>x.enable(false));await assert.rejects(x.adapter.createAndLink({nodeId:'a'}));assert.equal(x.state.skillTree.nodes[0].references.length,0);assert.equal(x.creates,1);x.intercept(null);x.enable(true);await x.adapter.createAndLink({nodeId:'a'});assert.equal(x.creates,1);assert.equal(x.state.skillTree.nodes[0].references.length,1);
});
test('selection cannot apply after node revision changes during picker',async()=>{
 const x=await setup();await x.adapter.createAndLink({nodeId:'a'});const ref=x.state.skillTree.nodes[0].references[0];await x.adapter.removeReference({nodeId:'a',referenceId:ref.id});
 const adapter=M.createSkillTreeKnowledgeAdapter({source:{getState:()=>x.state},skillTree:{service:x.service},isEnabled:()=>true,workspace:async()=>({library:x.library,chooseSkillDocument:async()=>{await x.service.dispatch({type:'node.archive',id:'a'});return ref.documentId;}})});
 await assert.rejects(adapter.selectExisting({nodeId:'a'}),/归档|更新/);assert.equal(x.state.skillTree.nodes[0].references.length,0);
});
test('explicit evidence preserves quote snapshot and captures whole current revision without library scan',async()=>{
 const x=await setup();await x.adapter.createAndLink({nodeId:'a'});const id=[...x.records.keys()][0];
 const quote=await x.library.reference(id,{text:'旧正文',page:1});await x.library.update(id,1,{text:'新正文'});
 assert.deepEqual(await x.adapter.resolveEvidence(quote),quote.snapshot);
 const current=await x.adapter.resolveEvidence({kind:'knowledge-document',docId:id});assert.equal(current.revision,2);assert.match(current.text,/新正文/);assert.equal(quote.snapshot.text,'旧正文');
});
test('runtime sender freezes selected references only and never refreshes captured skill revision',async()=>{
 const {createSkillEvidenceSender}=await import('../modules/skill-tree-advisor.mjs');assert.equal(typeof createSkillEvidenceSender,'function');let sent,resolves=0;
 const sender=createSkillEvidenceSender({captureSendGuard:()=>()=>{},send:async(...args)=>{sent=args;}},()=>async()=>{resolves++;return {revision:3,text:'当前'};});
 const target={kind:'skill-tree',nodeId:'a',revision:7},quote={kind:'knowledge-quote',snapshot:{revision:1,text:'旧'}},doc={kind:'knowledge-document',docId:'d'};
 await sender('成果',[target,quote,doc]);assert.equal(resolves,1);assert.equal(sent[1][0].revision,7);assert.equal(JSON.parse(sent[1][1].text).text,'旧');assert.equal(JSON.parse(sent[1][2].text).revision,3);
 await sender('普通资料对话',[doc]);assert.equal(resolves,1);assert.deepEqual(sent[1],[doc]);
});
