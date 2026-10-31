import test from 'node:test';import assert from 'node:assert/strict';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createSkillEvidenceSender} from '../modules/skill-tree-advisor.mjs';
import {createSkillTreeKnowledgeAdapter} from '../modules/skill-tree-knowledge.mjs';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function fixture(){
 let state={sp:0,settings:{plugins:Object.fromEntries(['ai-advisor','skill-tree','knowledge-base'].map(id=>[id,{status:'installed',enabled:true}]))},aiAdvisor:createAdvisorDefaults()},calls=0,beforeDurable,afterCommit,reply=()=>({text:'完成',toolCalls:[]});
 state.aiAdvisor.config.model='controlled';state.aiAdvisor.conversations[0].autoTitleState='done';
 const source={getState:()=>state,commit:async(fn,{guard}={})=>{guard?.();const d=structuredClone(state);fn(d);await beforeDurable?.();guard?.();state=d;afterCommit?.(state);return true;}};
 const skill=createSkillTreeService(source);await skill.initialize();await skill.dispatch({type:'node.create',data:{id:'a',targetMinutes:60}});
 const advisor=createAdvisorService({...source,skillTreeService:skill},{autoSync:false,knowledgeLibrary:{},transport:{chat:async()=>{calls++;return reply(calls);}}});
 const data=state.skillTree,node=data.nodes[0],target={kind:'skill-tree',nodeId:node.id,treeId:node.treeId,phaseId:node.activePhaseId,revision:data.revision,label:'能力'};
 return {advisor,source,skill,target,get state(){return state;},get calls(){return calls;},beforeDurable:fn=>beforeDurable=fn,afterCommit:fn=>afterCommit=fn,reply:fn=>reply=fn};
}
const doc={kind:'knowledge-document',docId:'doc',id:'whole',name:'资料'},quote={kind:'knowledge-quote',docId:'doc',id:'quote',name:'选段',snapshot:{revision:1,text:'旧成果'}};
for(const action of ['stop','dispose','configuration','conversation'])test(`I1 deferred prepare cannot send after ${action}`,async()=>{
 const f=await fixture(),wait=deferred(),entered=deferred();const send=createSkillEvidenceSender(f.advisor,()=>async()=>{entered.resolve();return wait.promise;});
 const pending=send('成果',[f.target,doc]);const refused=assert.rejects(pending,error=>error.name==='AbortError');await entered.promise;
 if(action==='configuration')await f.advisor.updateConfig({model:'other'});else if(action==='conversation'){const next=await f.advisor.createConversation();await f.advisor.selectConversation(next.id);}else f.advisor[action]();
 wait.resolve({revision:2,text:'当前成果'});await refused;assert.equal(f.calls,0);assert.equal(f.state.aiAdvisor.messages.length,0);f.advisor.dispose();
});
test('I2 revocation after final commit prevents conversation-title transport',async()=>{
 const f=await fixture();f.state.aiAdvisor.conversations[0].autoTitleState='eligible';f.afterCommit(state=>{if(state.aiAdvisor.messages.some(m=>m.role==='assistant'))state.settings.plugins['knowledge-base'].enabled=false;});
 const send=createSkillEvidenceSender(f.advisor,()=>async()=>({revision:2,text:'成果'}));await assert.rejects(send('成果',[f.target,doc]),/知识库|权限|取消/);assert.equal(f.calls,1);f.advisor.dispose();
});
test('I2 revocation after sixth tool commit prevents final-summary transport',async()=>{
 const f=await fixture();let commits=0;f.reply(n=>({text:'',toolCalls:[{id:'read-'+n,name:'skill_node_read',arguments:{id:'a'}}]}));f.afterCommit(state=>{if(++commits===7)state.settings.plugins['knowledge-base'].enabled=false;});
 const send=createSkillEvidenceSender(f.advisor,()=>async()=>({revision:2,text:'成果'}));await assert.rejects(send('成果',[f.target,doc]),/知识库|权限|取消/);assert.equal(f.calls,6);f.advisor.dispose();
});
test('I2 quote-only send refuses disabled KB without refreshing immutable quote',async()=>{
 const f=await fixture();f.state.settings.plugins['knowledge-base'].enabled=false;const send=createSkillEvidenceSender(f.advisor,()=>async()=>{throw Error('quote must not reread');});
 await assert.rejects(send('成果',[f.target,quote]),/知识库|权限/);assert.equal(f.calls,0);assert.equal(f.state.aiAdvisor.messages.length,0);assert.equal(quote.snapshot.text,'旧成果');f.advisor.dispose();
});
test('I2 whole read revocation rejects resolver result and actual send',async()=>{
 const f=await fixture(),wait=deferred(),entered=deferred();const adapter=createSkillTreeKnowledgeAdapter({source:f.source,skillTree:{service:f.skill},workspace:async()=>({library:{get:async()=>({revision:2,name:'资料'}),read:async()=>{entered.resolve();await wait.promise;return {revision:2,text:'当前成果',nextOffset:4,truncated:false};}}})});
 const pending=adapter.resolveEvidence(doc),refused=assert.rejects(pending,/知识库|启用/);await entered.promise;f.state.settings.plugins['knowledge-base'].enabled=false;wait.resolve();await refused;f.advisor.dispose();
});
test('I2 original knowledge permission remains checked during actual send durable wait',async()=>{
 const f=await fixture(),wait=deferred(),entered=deferred();f.beforeDurable(async()=>{entered.resolve();await wait.promise;});
 const send=createSkillEvidenceSender(f.advisor,()=>async()=>({revision:2,text:'当前成果'}));const pending=send('成果',[f.target,doc]);const refused=assert.rejects(pending,/知识库|权限|取消/);await entered.promise;f.state.settings.plugins['knowledge-base'].enabled=false;f.beforeDurable(null);wait.resolve();await refused;assert.equal(f.calls,0);assert.equal(f.state.aiAdvisor.messages.length,0);f.advisor.dispose();
});
