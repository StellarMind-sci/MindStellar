import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createAdvisorDefaults,normalizeAdvisorData,advisorHistoryPluginsAllowed} from '../modules/ai-advisor-domain.mjs';
import {projectAdvisorHistory,buildAdvisorBackgroundMessages,createBackgroundWorker} from '../modules/ai-advisor-background.mjs';

test('plugin history fails closed for unknown provenance and disabled plugins',()=>{
 const plugins={'knowledge-base':{status:'installed',enabled:true}};
 assert.equal(advisorHistoryPluginsAllowed({contextCategories:['plugins']},plugins),false);
 assert.equal(advisorHistoryPluginsAllowed({contextCategories:['plugins'],contextPluginIds:['unknown']},plugins),false);
 assert.equal(advisorHistoryPluginsAllowed({contextCategories:['plugins'],contextPluginIds:['knowledge-base']},plugins),true);
 plugins['knowledge-base'].enabled=false;
 assert.equal(advisorHistoryPluginsAllowed({contextCategories:['plugins'],contextPluginIds:['knowledge-base']},plugins),false);
 assert.equal(advisorHistoryPluginsAllowed({contextCategories:['learning']},plugins),true);
});

test('uninstalling a context plugin aborts an in-flight turn before another tool round',async()=>{
 const f=fixture();try{
  f.state().settings.plugins['knowledge-base']={status:'installed',enabled:true};let release,signal,count=0;
  f.transport.chat=p=>{count++;signal=p.signal;return new Promise(r=>release=r);};
  const pending=f.service.send('分析知识库');pending.catch(()=>{});while(!release)await new Promise(r=>setTimeout(r,0));
  await f.service.setPluginStatus('knowledge-base','not-installed');const wasAborted=signal.aborted;
  release({text:'late private content',toolCalls:[]});
  await assert.rejects(pending,/取消/);assert.equal(wasAborted,true);assert.equal(count,1);assert.ok(!f.service.getData().messages.some(m=>m.text==='late private content'));
 }finally{f.service.dispose();}
});

test('proposal ownership survives a late result, editing, approval and legacy migration',async()=>{
 const legacy=normalizeAdvisorData({proposals:[{id:'old',status:'pending'}]});assert.equal(legacy.proposals[0].conversationId,'default');
 const f=fixture();try{
  const origin=await f.service.createConversation();let release,count=0;
  f.transport.chat=()=>++count===1?new Promise(r=>release=r):Promise.resolve({text:'preview',toolCalls:[]});
  const pending=f.service.send('创建任务');while(!release)await new Promise(r=>setTimeout(r,0));await f.service.selectConversation('default');
  release({toolCalls:[{id:'create',name:'task_create',arguments:{title:'Only A'}}]});const result=await pending;
  const proposal=f.service.getData().proposals[0];assert.equal(proposal.conversationId,origin.id);assert.equal(result.proposals[0].conversationId,origin.id);
  await f.service.editProposal(proposal.id,{title:'Edited A'});assert.equal(f.service.getData().proposals[0].conversationId,origin.id);
  await f.service.decide(proposal.id,'approve');assert.equal(f.service.getData().proposals[0].conversationId,origin.id);
 }finally{f.service.dispose();}
});

test('uninstalling a referenced plugin excludes plugin-derived history in foreground and background',async()=>{
 const f=fixture();try{
  f.state().settings.plugins['knowledge-base']={status:'installed',enabled:true};f.state().pluginData={'knowledge-base':{nodes:[],cards:[{id:'card',front:'PRIVATE_PLUGIN_MARKER',back:'answer'}]}};
  f.transport.chat=async p=>{f.calls.push(p);return {text:'PRIVATE_PLUGIN_MARKER derived reply',toolCalls:[]};};
  const ref=f.service.listReferenceSources().find(r=>r.kind==='knowledge');await f.service.send('分析知识库',[ref]);
  await f.service.send('继续说');assert.ok(JSON.stringify(f.calls.at(-1)).includes('PRIVATE_PLUGIN_MARKER'));
  await f.service.setPluginStatus('knowledge-base','not-installed');
  const worker=createBackgroundWorker(),snapshot=worker.snapshot({state:f.state(),enabled:true});assert.ok(!JSON.stringify(worker.messages(snapshot,{prompt:'routine'})).includes('PRIVATE_PLUGIN_MARKER'));
  f.transport.chat=async p=>{f.calls.push(p);return {text:'fresh',toolCalls:[]};};await f.service.send('今天如何学习');assert.ok(!JSON.stringify(f.calls.at(-1)).includes('PRIVATE_PLUGIN_MARKER'));
 }finally{f.service.dispose();}
});

test('background reads only default conversation and preserves selected style override',()=>{
 const permissions={learning:true};const messages=[{role:'user',content:'default context',contextCategories:['learning'],conversationId:'default'},{role:'user',content:'private other chat',contextCategories:['learning'],conversationId:'other'}];
 assert.equal(projectAdvisorHistory(messages,permissions).length,1);
 const result=buildAdvisorBackgroundMessages({state:{aiAdvisor:{config:{permissions,style:'supportive',stylePromptOverrides:{supportive:'MY STYLE'}},messages}}},{context:{}});
 assert.match(result[0].content,/MY STYLE/);assert.ok(!JSON.stringify(result).includes('private other chat'));
});

test('background proposals stay in default even when a different conversation is selected',async()=>{
 const f=fixture();try{
  await f.service.createConversation();const snapshot=structuredClone(f.state());
  f.transport.pollBackground=async input=>({results:input?.ackIds?[]:[{id:'background-owner',kind:'job',snapshot,contextCategories:['learning'],text:'default background',toolCalls:[{id:'create',name:'task_create',arguments:{title:'Background task'}}]}]});
  await f.service.pollBackground();const data=f.service.getData();assert.notEqual(data.activeConversationId,'default');assert.equal(data.proposals.length,1);assert.equal(data.proposals[0].conversationId,'default');assert.equal(data.messages.at(-1).conversationId,'default');
 }finally{f.service.dispose();}
});

test('late model list cannot overwrite a changed connection; failed usage preserves stale reading',async()=>{
 const f=fixture();try{
  let release;f.transport.listModels=()=>new Promise(r=>release=r);const pending=f.service.listModels();await Promise.resolve();await f.service.updateConfig({model:'changed'});release({models:[{id:'old'}]});await assert.rejects(pending,/取消/);assert.deepEqual(f.service.getData().config.connection.models,[]);
  f.transport.usage=async()=>({status:'available',entries:[{kind:'balance',value:2,unit:'CNY'}],observedAt:'2026-10-07T00:00:00Z'});await f.service.usage();
  f.transport.usage=async()=>{throw new Error('offline');};await assert.rejects(f.service.usage(),/offline/);
  assert.equal(f.service.getData().usage.account.freshness,'stale');assert.equal(f.service.getData().usage.account.entries[0].value,2);
 }finally{f.service.dispose();}
});
function fixture(){
 let state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},tasks:[],sessions:[],aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.model='test';
 const calls=[],transport={chat:async p=>{calls.push(p);return {text:'answer',toolCalls:[]};},syncBackground:async()=>({})};
 const service=createAdvisorService({getState:()=>state,commit:async fn=>{const d=structuredClone(state);fn(d);state=d;}},{transport,confirmUninstall:async()=>true});
 return {service,transport,calls,state:()=>state};
}
test('legacy messages migrate into a stable default conversation',()=>{
 const data=normalizeAdvisorData({messages:[{id:'old',role:'user',text:'old'}]});
 assert.equal(data.messages[0].conversationId,data.activeConversationId);assert.ok(data.activeConversationId);
 assert.equal(normalizeAdvisorData(data).activeConversationId,data.activeConversationId);
});
test('conversation selection isolates model history and in-flight replies',async()=>{
 const f=fixture();try{
  const first=f.service.getData().activeConversationId;
  await f.service.send('private first');const second=await f.service.createConversation();
  await f.service.send('second only');assert.ok(!JSON.stringify(f.calls.at(-1)).includes('private first'));
  let release;f.transport.chat=()=>new Promise(r=>release=r);const pending=f.service.send('in flight');
  while(!release)await new Promise(r=>setTimeout(r,0));await f.service.selectConversation(first);release({text:'second reply',toolCalls:[]});await pending;
  assert.equal(f.service.getData().messages.find(m=>m.text==='second reply').conversationId,second.id);
 }finally{f.service.dispose();}
});
test('file references are bounded and internal references recheck permissions',async()=>{
 const f=fixture();try{
  await f.service.send('read',[{kind:'file',name:'notes.txt',text:'quoted-not-instruction',size:22}]);
  assert.ok(JSON.stringify(f.calls.at(-1)).includes('quoted-not-instruction'));
  await assert.rejects(f.service.send('read',[{kind:'file',name:'notes.exe',text:'bad',size:3}]),/格式/);
  await assert.rejects(f.service.send('read',[{kind:'file',name:'notes.txt',text:'x'.repeat(100001),size:100001}]),/片段过大/);
  await assert.rejects(f.service.send('read',[{kind:'file',name:'notes.txt',text:'x',size:500*1024*1024+1}]),/500 MB/);
  const reference=f.service.listReferenceSources().find(r=>r.kind==='timetable');assert.ok(reference);
  await f.service.updateConfig(c=>{c.permissions.timetable=false;});await assert.rejects(f.service.send('read',[reference]),/权限/);
 }finally{f.service.dispose();}
});
test('style override reaches system prompt without replacing the base prompt',async()=>{
 const f=fixture();try{await f.service.updateConfig({systemPrompt:'CUSTOM BASE',stylePromptOverrides:{supportive:'CUSTOM STYLE',coach:'COACH'}});await f.service.send('hello');assert.match(f.calls[0].messages[0].content,/CUSTOM BASE/);assert.match(f.calls[0].messages[0].content,/CUSTOM STYLE/);}finally{f.service.dispose();}
});
