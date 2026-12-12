import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
import {parseGeneratedPlugin,startAdvisorPluginCreation,PLUGIN_CREATION_DRAFT} from '../modules/ai-advisor-plugin-task.mjs';

const pkg=()=>({manifest:{schemaVersion:1,id:'review-cards',name:'复习卡片',version:'1.0.0',description:'复习',tags:['学习'],kind:'sandbox',entry:'index.html'},files:{'index.html':'<button>下一张</button>'}});
function fixture(){
 let state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};
 state.aiAdvisor.config.model='configured-model';
 const calls=[],imports=[];
 const transport={chat:async request=>{calls.push(request);return {text:JSON.stringify(pkg()),toolCalls:[]};},syncBackground:async()=>({})};
 const source={getState:()=>state,commit:async fn=>{const draft=structuredClone(state);fn(draft);state=draft;},importGeneratedPlugin:async(value,{guard})=>{guard();imports.push(value);}};
 const service=createAdvisorService(source,{transport});
 return {service,source,transport,calls,imports};
}

test('creation opens a new persisted task and prefill without sending a request',async()=>{
 const f=fixture();try{
  const old=f.service.getData().activeConversationId;let draft;
  const task=await startAdvisorPluginCreation(f.service,args=>{draft=args.text;});
  assert.notEqual(task.id,old);assert.equal(task.task,'plugin-create');
  assert.equal(f.service.getData().conversations.find(c=>c.id===task.id).task,'plugin-create');
  assert.equal(draft,PLUGIN_CREATION_DRAFT);assert.equal(f.calls.length,0);assert.equal(f.imports.length,0);
 }finally{f.service.dispose();}
});
test('generation reuses configured model, isolates history, validates and imports once',async()=>{
 const f=fixture();try{
  await f.service.updateData(d=>{d.messages.push({id:'private',conversationId:'default',role:'user',text:'PRIVATE_LEARNING_DATA',contextCategories:[]});});
  const task=await f.service.createPluginConversation();const result=await f.service.send('制作复习卡片');
  assert.equal(f.calls[0].config.model,'configured-model');assert.deepEqual(f.calls[0].tools,[]);
  assert.ok(!JSON.stringify(f.calls[0]).includes('PRIVATE_LEARNING_DATA'));
  assert.equal(f.imports.length,1);assert.deepEqual(f.imports[0],pkg());assert.match(result.text,/复习卡片.*个人区/);
  assert.equal(f.service.getData().messages.at(-1).conversationId,task.id);assert.equal(f.service.getData().messages.at(-1).generatedPlugin.id,'review-cards');
  assert.equal(f.service.getData().proposals.length,0);
 }finally{f.service.dispose();}
});
test('invalid, reserved and tool-only model outputs never import',async()=>{
 for(const output of [{text:'not JSON'}, {text:JSON.stringify({...pkg(),manifest:{...pkg().manifest,id:'ai-advisor'}})}, {text:JSON.stringify(pkg()),toolCalls:[{name:'task_create'}]}]){
  const f=fixture();try{
   await f.service.createPluginConversation();f.transport.chat=async()=>output;
   await assert.rejects(f.service.send('制作插件'),/插件/);assert.equal(f.imports.length,0);
   assert.equal(f.service.getData().messages.at(-1).status,'failed');
  }finally{f.service.dispose();}
 }
 assert.deepEqual(parseGeneratedPlugin('```json\n'+JSON.stringify(pkg())+'\n```'),pkg());
});
test('cancelled late generation never imports or reports success',async()=>{
 const f=fixture();try{
  await f.service.createPluginConversation();let release;
  f.transport.chat=()=>new Promise(resolve=>{release=resolve;});const pending=f.service.send('制作插件');
  while(!release)await new Promise(resolve=>setTimeout(resolve,0));f.service.stop();release({text:JSON.stringify(pkg())});
  await assert.rejects(pending,/取消/);assert.equal(f.imports.length,0);
  assert.equal(f.service.getData().messages.at(-1).status,'cancelled');
 }finally{f.service.dispose();}
});
test('switching conversations keeps late result in originating task',async()=>{
 const f=fixture();try{
  const task=await f.service.createPluginConversation();let release;
  f.transport.chat=()=>new Promise(resolve=>{release=resolve;});const pending=f.service.send('制作插件');
  while(!release)await new Promise(resolve=>setTimeout(resolve,0));await f.service.selectConversation('default');release({text:JSON.stringify(pkg())});await pending;
  assert.equal(f.service.getData().activeConversationId,'default');assert.equal(f.service.getData().messages.at(-1).conversationId,task.id);
 }finally{f.service.dispose();}
});
test('duplicate/import failure leaves failed message and no success claim, retry recovers',async()=>{
 const f=fixture();try{
  await f.service.createPluginConversation();f.source.importGeneratedPlugin=async()=>{throw new Error('已有同名插件，请修改名称后重试。');};
  await assert.rejects(f.service.send('制作插件'),/同名/);const failed=f.service.getData().messages.at(-1);
  assert.equal(failed.status,'failed');assert.equal(f.service.getData().messages.filter(m=>m.role==='assistant').length,0);
  f.source.importGeneratedPlugin=async(value,{guard})=>{guard();f.imports.push(value);};
  await f.service.retryMessage(failed.id);assert.equal(f.imports.length,1);assert.equal(f.service.getData().messages.at(-1).status,'complete');
 }finally{f.service.dispose();}
});
test('missing adapter/model and attachments reject before model execution',async()=>{
 const f=fixture();try{
  await f.service.createPluginConversation();await assert.rejects(f.service.send('制作插件',[{kind:'file'}]),/附件/);
  delete f.source.importGeneratedPlugin;await assert.rejects(f.service.send('制作插件'),/个人区/);
  f.source.importGeneratedPlugin=async()=>{};await f.service.updateConfig({model:''});await assert.rejects(f.service.send('制作插件'),/模型/);
  assert.equal(f.calls.length,0);
 }finally{f.service.dispose();}
});
