import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
function fixture(extra={}){
 let state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true},'knowledge-base':{status:'not-installed',enabled:false}}},tasks:[],sessions:[],goals:{dailyHours:4,dailyTasks:3},sleepRecords:[],exerciseRecords:[],events:[],keyDates:[],sp:0,spHistory:[],aiAdvisor:createAdvisorDefaults(),...extra};
 state.aiAdvisor.config.model='fixture-model';const alerts=[],calls=[];let writesFail=false;const source={getState:()=>state,today:()=> '2026-10-07',commit:async fn=>{const draft=structuredClone(state);fn(draft);if(writesFail)throw new Error('disk failure');state=draft;},setPluginStatus:(id,status)=>({...state.settings,plugins:{...state.settings.plugins,[id]:{status,enabled:status==='installed',visible:status==='installed',version:status==='installed'?'1.0.0':null}}}),refresh(){},toast(message){alerts.push(message);}};
 const transport={chat:async payload=>{calls.push(payload);return calls.length===1?{text:'先看看修改预览。',toolCalls:[{id:'call-1',name:'task_create',arguments:{title:'图论复习',subject:'数学'}}],usage:{inputTokens:7,outputTokens:3,totalTokens:10}}:{text:'提案还未应用，需要你确认。',toolCalls:[],usage:{inputTokens:2,outputTokens:1,totalTokens:3}};},status:async()=>({connected:true}),syncBackground:async()=>({backgroundRunning:false}),pollBackground:async()=>({results:[]}),configure:async()=>({connected:true,credentialStored:true}),disconnect:async()=>{},uninstall:async()=>({credentialsRevoked:true}),setPairingCode(){},listModels:async()=>[],testConnection:async()=>({ok:true}),usage:async()=>({status:'unsupported'}),transcribe:async()=>({text:'识别文本'})};
 const service=createAdvisorService(source,{transport,now:()=>new Date('2026-10-07T12:00:00+09:00'),confirmUninstall:async()=>true,onNotify:message=>alerts.push(message)});
 return {service,transport,calls,alerts,getState:()=>state,mutate:fn=>fn(state),failWrites:value=>{writesFail=value;}};
}
test('failed model test persists a safe failure and clears an earlier verified state',async()=>{
 const f=fixture();await f.service.testConnection();f.transport.testConnection=async()=>{throw Object.assign(new Error('raw-secret-fixture'),{code:'provider_credentials_rejected'});};
 await assert.rejects(f.service.testConnection());const connection=f.service.getData().config.connection;
 assert.equal(connection.status,'failed');assert.equal(connection.error,'provider_credentials_rejected');assert.equal(JSON.stringify(connection).includes('raw-secret-fixture'),false);
});
test('page status clears persisted configured credentials when the current runtime has none',async()=>{
 const f=fixture();f.mutate(state=>{state.aiAdvisor.config.connection={configured:true,credentialStored:true,status:'verified',models:[]};});f.transport.status=async()=>({runtimeAvailable:true,configured:false,connected:false,connectionStatus:'disconnected',error:null});
 const status=await f.service.status();assert.equal(status.connected,false);assert.equal(f.service.getData().config.connection.configured,false);assert.equal(f.service.getData().config.connection.status,'disconnected');
});
test('saving playback-only voice settings does not reconfigure the verified model connection',async()=>{
 const f=fixture();await f.service.configure({providerId:'deepseek',model:'m'},'fixture');await f.service.testConnection();let reconfigured=0;f.transport.configure=async()=>{reconfigured++;return {configured:true};};
 const voice=structuredClone(f.service.getData().config.voice);voice.rate=1.25;await f.service.configureStt(voice);
 assert.equal(reconfigured,0);assert.equal(f.service.getData().config.connection.status,'verified');assert.equal(f.service.getData().config.voice.rate,1.25);
});
test('model discovery credential failure also clears the service connection chip state',async()=>{
 const f=fixture();await f.service.testConnection();f.transport.listModels=async()=>{throw Object.assign(new Error('private credential detail'),{code:'provider_credentials_rejected'});};
 await assert.rejects(f.service.listModels());const connection=f.service.getData().config.connection;assert.equal(connection.status,'failed');assert.equal(connection.error,'provider_credentials_rejected');assert.equal(JSON.stringify(connection).includes('private credential detail'),false);
});
test('an unconfirmed model test result is not stored as a verified connection',async()=>{
 const f=fixture();f.transport.testConnection=async()=>({});await f.service.testConnection();assert.equal(f.service.getData().config.connection.status,'failed');
});

test('permission denial during model discovery clears the service connection chip',async()=>{
 const f=fixture();await f.service.testConnection();f.transport.listModels=async()=>{throw Object.assign(new Error('private fixture detail'),{code:'provider_permission_denied'});};
 await assert.rejects(f.service.listModels());const connection=f.service.getData().config.connection;assert.equal(connection.status,'failed');assert.equal(connection.error,'provider_permission_denied');assert.ok(!JSON.stringify(connection).includes('private fixture detail'));
});
test('model task calls produce editable previews and only approval commits real data',async()=>{
 const f=fixture();await f.service.send('创建一个数学任务');assert.equal(f.getState().tasks.length,0);assert.equal(f.getState().aiAdvisor.proposals[0].status,'pending');
 const proposal=f.getState().aiAdvisor.proposals[0];await f.service.editProposal(proposal.id,{title:'重新核对图论',subject:'数学'});assert.equal(f.getState().tasks.length,0);
 await f.service.decide(proposal.id,'approve');assert.equal(f.getState().tasks[0].title,'重新核对图论');assert.equal(f.getState().aiAdvisor.proposals[0].status,'approved');
 assert.equal(f.getState().aiAdvisor.usage.totalTokens,16);
});
test('cancellation and changed snapshots never apply previewed mutations',async()=>{
 const f=fixture();await f.service.send('创建任务');const id=f.getState().aiAdvisor.proposals[0].id;await f.service.decide(id,'cancel');assert.equal(f.getState().tasks.length,0);assert.equal(f.getState().aiAdvisor.proposals[0].status,'cancelled');
 const g=fixture();await g.service.send('创建任务');g.mutate(s=>s.tasks.push({id:'manual',title:'手动新增'}));await assert.rejects(g.service.decide(g.getState().aiAdvisor.proposals[0].id,'approve'),/conflict|冲突/i);assert.equal(g.getState().tasks.length,1);
});
test('cancelled or uninstalled generations cannot append late responses or proposals',async()=>{
 const f=fixture();let release;f.transport.chat=()=>new Promise(resolve=>{release=resolve;});const pending=f.service.send('创建任务');for(let i=0;i<20&&!release;i++)await new Promise(resolve=>setTimeout(resolve,0));f.service.stop();release({text:'late reply',toolCalls:[{id:'late',name:'task_create',arguments:{title:'late'}}]});await assert.rejects(pending,/cancel|取消/i);assert.equal(f.getState().tasks.length,0);assert.equal(f.getState().aiAdvisor.proposals.length,0);assert.ok(!f.getState().aiAdvisor.messages.some(m=>m.text==='late reply'));
});
test('revoked health permission forbids sending a report health reference',async()=>{
 const f=fixture();f.mutate(s=>s.aiAdvisor.config.permissions.health=false);await assert.rejects(f.service.send('分析这个引用',[{kind:'report',range:{start:'2026-10-07',end:'2026-10-07'},blocks:['health'],data:{health:{sleepHours:7}}}]),/permission|权限/i);assert.equal(f.calls.length,0);assert.equal(f.getState().tasks.length,0);
});
test('uninstall revokes credentials and jobs while preserving profile, chats and annotation history',async()=>{
 const f=fixture();f.mutate(s=>{s.aiAdvisor.config.advisorName='小星';s.aiAdvisor.messages.push({id:'old',role:'assistant',text:'历史回复'});s.aiAdvisor.annotations.push({id:'a',comment:'历史批注'});s.aiAdvisor.jobs.push({id:'j',status:'active',prompt:'提醒'});});
 await f.service.setPluginStatus('ai-advisor','not-installed');assert.equal(f.getState().settings.plugins['ai-advisor'].status,'not-installed');assert.equal(f.getState().aiAdvisor.messages[0].text,'历史回复');assert.equal(f.getState().aiAdvisor.annotations.length,1);assert.equal(f.getState().aiAdvisor.jobs[0].status,'cancelled');
 await f.service.setPluginStatus('ai-advisor','installed');assert.equal(f.getState().aiAdvisor.config.advisorName,'小星');assert.equal(f.getState().aiAdvisor.config.autonomy.enabled,false);assert.equal(f.getState().aiAdvisor.jobs[0].status,'cancelled');
});
test('background result remains retrievable when primary persistence fails and is acknowledged after commit',async()=>{
 const f=fixture();const row={id:'bg1',triggerId:'job:j1:once',jobId:'j1',kind:'job',createdAt:'2026-10-07T03:00:00Z',snapshot:structuredClone(f.getState()),text:'后台建议',toolCalls:[{id:'bg-tool',name:'task_create',arguments:{title:'后台任务提案'}}],usage:{inputTokens:4,outputTokens:2,totalTokens:6}};let queued=[row];
 f.transport.pollBackground=async input=>{if(input?.ackIds)queued=queued.filter(r=>!input.ackIds.includes(r.id));return {results:structuredClone(queued)};};f.failWrites(true);await assert.rejects(f.service.pollBackground(),/disk failure/);assert.equal(queued.length,1);
 f.failWrites(false);await f.service.pollBackground();assert.equal(queued.length,0);assert.equal(f.getState().tasks.length,0);assert.equal(f.getState().aiAdvisor.proposals[0].status,'pending');await f.service.pollBackground();assert.equal(f.getState().aiAdvisor.messages.filter(m=>m.text==='后台建议').length,1);
});
test('turning custom speech recognition off removes its gateway configuration',async()=>{
 const f=fixture();f.mutate(s=>{s.aiAdvisor.config.connection.configured=true;s.aiAdvisor.config.voice.stt={mode:'model',consent:true,baseUrl:'https://speech.example/audio/transcriptions',model:'speech-1'};});let sent;
 f.transport.configure=async config=>{sent=config;return {credentialStored:true};};const voice=structuredClone(f.getState().aiAdvisor.config.voice);voice.stt.mode='off';await f.service.configureStt(voice);assert.equal(sent.stt,undefined);assert.equal(f.getState().aiAdvisor.config.voice.stt.mode,'off');
});
test('stop aborts an in-flight speech request and discards its late result',async()=>{
 const f=fixture();f.mutate(s=>{s.aiAdvisor.config.voice.stt={mode:'model',consent:true,baseUrl:'https://speech.example/audio/transcriptions',model:'speech-1'};});let release,signal;
 f.transport.transcribe=payload=>{signal=payload.signal;return new Promise(resolve=>release=resolve);};const pending=f.service.transcribe({audio:new Blob(['voice'])});await Promise.resolve();f.service.stop();const cancelled=signal?.aborted;release({text:'late audio'});await assert.rejects(pending,/cancel|取消/i);assert.equal(cancelled,true);
});
test('late background polls cannot revive a plugin after uninstall',async()=>{
 const f=fixture();let release;f.transport.pollBackground=input=>input?.ackIds?Promise.resolve({results:[]}):new Promise(resolve=>release=resolve);const pending=f.service.pollBackground();await Promise.resolve();await f.service.setPluginStatus('ai-advisor','not-installed');release({results:[{id:'late-bg',text:'late background',toolCalls:[{id:'t',name:'task_create',arguments:{title:'late task'}}]}]});await assert.rejects(pending,/cancel|取消/i);assert.equal(f.getState().aiAdvisor.proposals.length,0);assert.ok(!f.getState().aiAdvisor.messages.some(m=>m.text==='late background'));
});
test('revoked background data is not relabelled and replayed as safe history',async()=>{
 const f=fixture();const snapshot=structuredClone(f.getState());snapshot.sleepRecords=[{id:'sleep',date:'2026-10-07',hours:2}];f.mutate(s=>s.aiAdvisor.config.permissions.health=false);f.transport.pollBackground=async input=>({results:input?.ackIds?[]:[{id:'private-bg',snapshot,text:'PRIVATE_OLD_HEALTH_DETAILS',toolCalls:[]}]});await f.service.pollBackground();f.transport.chat=async p=>{f.calls.push(p);return {text:'ordinary response',toolCalls:[]};};await f.service.send('今天学习什么？');assert.ok(!JSON.stringify(f.calls).includes('PRIVATE_OLD_HEALTH_DETAILS'));
});
test('late connection setup after uninstall cannot restore configured status',async()=>{
 const f=fixture();let release;f.transport.configure=()=>new Promise(resolve=>release=resolve);const pending=f.service.configure({provider:'openai',model:'fixture-model'},'test-only-key');pending.catch(()=>{});for(let i=0;i<20&&!release;i++)await new Promise(r=>setTimeout(r,0));const removal=f.service.setPluginStatus('ai-advisor','not-installed');await new Promise(r=>setTimeout(r,0));release({credentialStored:true});await assert.rejects(pending,/cancel|取消/i);await removal;assert.equal(f.getState().aiAdvisor.config.connection.configured,false);
});
test('historical full-category tool reads are excluded after permission revocation',async()=>{
 const f=fixture();f.transport.chat=async p=>{f.calls.push(p);return f.calls.length===1?{text:'read first',toolCalls:[{id:'i',name:'information_read',arguments:{categories:['health']}}]}:{text:'PRIVATE_TOOL_HEALTH_RESULT',toolCalls:[]};};await f.service.send('帮我了解现状');await f.service.updateConfig(c=>{c.permissions.health=false;});f.calls.length=0;f.transport.chat=async p=>{f.calls.push(p);return {text:'ordinary response',toolCalls:[]};};await f.service.send('今天的学习任务');assert.ok(!JSON.stringify(f.calls).includes('PRIVATE_TOOL_HEALTH_RESULT'));
});
test('each reply inherits every category of history actually sent to the model',async()=>{
 const f=fixture();f.mutate(s=>s.aiAdvisor.messages.push({id:'old-health',role:'assistant',text:'private old health facts',contextCategories:['health']}));let count=0;f.transport.chat=async p=>{f.calls.push(p);return {text:++count===1?'DERIVED_PRIVATE_HEALTH_FACTS':'ordinary answer',toolCalls:[]};};
 await f.service.send('今天的学习安排');assert.ok(f.getState().aiAdvisor.messages.at(-1).contextCategories.includes('health'));await f.service.updateConfig(c=>{c.permissions.health=false;});f.calls.length=0;await f.service.send('继续安排学习');assert.ok(!JSON.stringify(f.calls).includes('DERIVED_PRIVATE_HEALTH_FACTS'));
});
test('background autonomous proposals cannot exceed the user autonomous capability subset',async()=>{
 const f=fixture();f.mutate(s=>s.aiAdvisor.config.autonomy.capabilities=['reminder']);const snapshot=structuredClone(f.getState());f.transport.pollBackground=async input=>({results:input?.ackIds?[]:[{id:'capability-bg',kind:'interval',snapshot,contextCategories:['learning'],text:'建议',toolCalls:[{id:'task',name:'task_create',arguments:{title:'未授权的自主操作'}}]}]});await f.service.pollBackground();assert.equal(f.getState().aiAdvisor.proposals.length,0);assert.ok(f.getState().aiAdvisor.activity.some(a=>a.type==='background-tool-rejected'));
});
test('polling completed jobs does not manufacture duplicate job.executed events already owned by the host',async()=>{
 const f=fixture();const row={id:'done-job',kind:'job',jobId:'j',triggerId:'job:j:once',jobEventId:'job-executed-job:j:once',text:'完成',contextCategories:['learning'],toolCalls:[]};f.transport.pollBackground=async input=>({results:input?.ackIds?[]:[row]});let synced;f.transport.syncBackground=async payload=>{synced=payload;return {};};await f.service.pollBackground();await f.service.syncBackground();assert.deepEqual(synced.events,[]);
});
test('connection reconfiguration is serialized so stale cleanup cannot clear a newer key',async()=>{
 const f=fixture(),starts=[],releases=[];let connected=null;f.transport.configure=config=>{starts.push(config.model);return new Promise(resolve=>releases.push(()=>{connected=config.model;resolve({credentialStored:true});}));};f.transport.disconnect=async()=>{connected=null;};
 const old=f.service.configure({providerId:'openai',model:'old-model'},'fixture-old').catch(error=>error);for(let i=0;i<20&&!releases.length;i++)await new Promise(r=>setTimeout(r,0));const recent=f.service.configure({providerId:'openai',model:'new-model'},'fixture-new');await new Promise(r=>setTimeout(r,0));const overlapping=starts.length>1;releases[0]();const oldError=await old;for(let i=0;i<20&&releases.length<2;i++)await new Promise(r=>setTimeout(r,0));releases[1]();await recent;assert.equal(overlapping,false);assert.equal(oldError.name,'AbortError');assert.equal(connected,'new-model');assert.equal(f.getState().aiAdvisor.config.model,'new-model');
});
test('exercise model previews never disclose revoked learning SP history while local snapshots preserve it',async()=>{
 const f=fixture({sp:20,spHistory:[{id:'private-sp',reason:'PRIVATE_COMPLETED_LEARNING_TASK',amount:2}]});f.mutate(s=>s.aiAdvisor.config.permissions.learning=false);f.transport.chat=async p=>{f.calls.push(p);return f.calls.length===1?{text:'运动提案',toolCalls:[{id:'exercise',name:'exercise_create',arguments:{date:'2026-10-07',type:'步行',duration:30,intensity:'medium'}}]}:{text:'请核对运动预览',toolCalls:[]};};await f.service.send('记录今天的运动');assert.ok(!JSON.stringify(f.calls).includes('PRIVATE_COMPLETED_LEARNING_TASK'));assert.ok(JSON.stringify(f.getState().aiAdvisor.proposals[0].after).includes('PRIVATE_COMPLETED_LEARNING_TASK'));
});
test('report tool previews filter historical annotations from currently denied report categories',async()=>{
 const f=fixture();f.mutate(s=>{s.aiAdvisor.config.permissions.health=false;s.aiAdvisor.annotations=[{id:'old-health',range:{start:'2026-10-07',end:'2026-10-07'},blockId:'health',comment:'PRIVATE_HISTORICAL_HEALTH_INK',score:60,status:'approved'}];});f.transport.chat=async p=>{f.calls.push(p);return f.calls.length===1?{text:'报告提案',toolCalls:[{id:'ink',name:'report_annotate',arguments:{range:{start:'2026-10-07',end:'2026-10-07'},annotations:[{blockId:'tasks',comment:'先完成一个任务',score:75}]}}]}:{text:'先核对学习批注',toolCalls:[]};};await f.service.send('请批注学习任务报告');assert.ok(!JSON.stringify(f.calls).includes('PRIVATE_HISTORICAL_HEALTH_INK'));assert.ok(JSON.stringify(f.getState().aiAdvisor.proposals[0].before).includes('PRIVATE_HISTORICAL_HEALTH_INK'));
});
test('multi-round tool conversations preserve provider thought signatures',async()=>{
 const f=fixture();let round=0;f.transport.chat=async payload=>{if(++round===1)return {text:'先读任务',toolCalls:[{id:'signed-read',name:'information_read',arguments:{categories:['learning']},thoughtSignature:'fixture-thought-signature'}]};const message=payload.messages.find(m=>m.role==='assistant'&&m.tool_calls?.length);assert.equal(message.tool_calls[0].thoughtSignature,'fixture-thought-signature');return {text:'已核对',toolCalls:[]};};await f.service.send('核对学习任务');assert.equal(round,2);
});
test('browser recognition passes the actual window payload without requiring a custom model',async()=>{
 const f=fixture();f.mutate(s=>s.aiAdvisor.config.voice.stt.mode='browser');let sent=0;f.transport.transcribe=async()=>{sent++;return {text:'unexpected'};};assert.deepEqual(await f.service.transcribe({browser:{text:'真实浏览器草稿',language:'zh-CN'}}),{text:'真实浏览器草稿'});assert.equal(sent,0);
});
test('one-time model consent is bound to the current STT endpoint and is never persisted',async()=>{
 const f=fixture(),endpoint='https://speech.example/audio/transcriptions';f.mutate(s=>s.aiAdvisor.config.voice.stt={mode:'model',consent:false,baseUrl:endpoint,model:'speech-1'});let received;f.transport.transcribe=async payload=>{received=payload.audio;return {text:'本次同意的草稿'};};const audio=new Blob(['voice'],{type:'audio/webm;codecs=opus'});
 await assert.rejects(f.service.transcribe({audioBlob:audio,remoteConsent:{granted:true,mode:'model',endpoint:'https://wrong.example/transcriptions'}}),/允许|同意|配置/);assert.equal(received,undefined);assert.deepEqual(await f.service.transcribe({audioBlob:audio,remoteConsent:{granted:true,mode:'model',endpoint}}),{text:'本次同意的草稿'});assert.equal(received,audio);assert.equal(f.getState().aiAdvisor.config.voice.stt.consent,false);
});
test('custom voice credentials cannot be silently discarded before a secure connection is configured',async()=>{
 const f=fixture();const voice=structuredClone(f.getState().aiAdvisor.config.voice);voice.stt={mode:'model',consent:true,baseUrl:'https://speech.example/transcriptions',model:'speech-1'};await assert.rejects(f.service.configureStt(voice,'fixture-private-speech-key'),/先.*连接/);assert.equal(f.getState().aiAdvisor.config.voice.stt.mode,'off');
});
test('restore suspension stops old background snapshots before replacing app data without sending business contents',async()=>{
 const f=fixture({tasks:[{id:'private',title:'PRIVATE_OLD_RESTORE_DATA'}]});f.mutate(s=>{s.aiAdvisor.config.connection.configured=true;s.aiAdvisor.config.autonomy.enabled=true;});let synced;f.transport.syncBackground=async payload=>{synced=payload;return {backgroundRunning:false};};await f.service.suspendBackground();assert.equal(synced.enabled,false);assert.deepEqual(synced.jobs,[]);assert.deepEqual(synced.events,[]);assert.equal(synced.config,undefined);assert.ok(!JSON.stringify(synced).includes('PRIVATE_OLD_RESTORE_DATA'));assert.equal(f.getState().tasks[0].title,'PRIVATE_OLD_RESTORE_DATA');
});

test('failed first configuration and failed revocation cannot falsely finish uninstall',async()=>{
 const f=fixture();let stored=false;
 f.transport.configure=async()=>{stored=true;f.failWrites(true);return {credentialStored:true};};
 f.transport.disconnect=async()=>{throw new Error('fixture cleanup unavailable');};
 f.transport.uninstall=async()=>{throw new Error('fixture cleanup unavailable');};
 await assert.rejects(f.service.configure({providerId:'openai',model:'fixture-model'},'fixture-key'),/disk failure/);
 f.failWrites(false);assert.equal(stored,true);assert.equal(f.service.getData().config.connection.configured,false);
 await assert.rejects(f.service.setPluginStatus('ai-advisor','not-installed'),/安全撤销/);
 assert.equal(f.service.isInstalled(),true);assert.equal(f.service.getData().config.connection.cleanupRequired,true);
 f.transport.uninstall=async()=>{stored=false;return {credentialsRevoked:true};};
 await f.service.setPluginStatus('ai-advisor','not-installed');assert.equal(stored,false);assert.equal(f.service.getData().config.connection.cleanupRequired,false);
});

test('configuration intent must persist before any credential is sent and cleanup state survives normalization',async()=>{
 const f=fixture();let calls=0;f.transport.configure=async()=>{calls++;return {credentialStored:true};};f.failWrites(true);
 await assert.rejects(f.service.configure({providerId:'openai',model:'fixture-model'},'fixture-key'),/disk failure/);assert.equal(calls,0);
 const g=fixture();g.transport.configure=async()=>{throw new Error('fixture uncertain remote configuration');};g.transport.disconnect=async()=>{throw new Error('fixture cleanup unavailable');};
 await assert.rejects(g.service.configure({providerId:'openai',model:'fixture-model'},'fixture-key'),/uncertain/);
 assert.equal(g.service.getData().config.connection.cleanupRequired,true);assert.equal(JSON.stringify(g.getState()).includes('fixture-key'),false);
 g.transport.disconnect=async()=>({credentialsRevoked:true});await g.service.disconnect();assert.equal(g.service.getData().config.connection.cleanupRequired,false);
});

test('reference picker preserves one plan and report date scope in outgoing context',async()=>{
 const f=fixture({timetable:{selectedPlanId:'a',plans:[{id:'a',name:'Alpha',cards:[]},{id:'b',name:'OtherPrivatePlan',cards:[]}]},sessions:[{id:'old',startAt:'2026-10-01T12:00:00',mode:'focus',durationSec:5400},{id:'today',startAt:'2026-10-07T12:00:00',mode:'focus',durationSec:1800}]});
 const ref=f.service.createReference('timetable',{planId:'a'});assert.equal(ref.snapshot.plans.length,1);assert.equal(ref.planId,'a');
 f.transport.chat=async payload=>{f.calls.push(payload);return {text:'ok'};};await f.service.send('分析时间表',[ref]);assert.ok(!JSON.stringify(f.calls).includes('OtherPrivatePlan'));
 const report=f.service.createReference('report',{start:'2026-10-07',end:'2026-10-07',blocks:['learning']});assert.equal(report.data.learning.sessionCount,1);assert.equal(report.data.learning.daily.length,1);f.calls.length=0;await f.service.send('分析报告',[report]);assert.ok(!JSON.stringify(f.calls).includes('2026-10-01')); 
 f.mutate(s=>s.aiAdvisor.config.permissions.health=false);assert.throws(()=>f.service.createReference('report',{start:'2026-10-07',end:'2026-10-07',blocks:['health']}),/权限/);
 assert.throws(()=>f.service.createReference('timetable',{planId:'missing'}),/不存在/);
});

 test('report source remains available with only health or events permission',()=>{
 for(const category of ['health','events']){
  const f=fixture();f.mutate(s=>{s.aiAdvisor.config.permissions.learning=false;s.aiAdvisor.config.permissions.health=category==='health';s.aiAdvisor.config.permissions.events=category==='events';});
  const report=f.service.listReferenceSources().find(r=>r.kind==='report');assert.ok(report);assert.deepEqual(report.blocks,[category]);assert.deepEqual(Object.keys(report.data),[category]);
  assert.throws(()=>f.service.createReference('report',{blocks:['learning']}),/权限/);
 }
 const f=fixture();f.mutate(s=>{s.aiAdvisor.config.permissions.learning=false;s.aiAdvisor.config.permissions.health=false;s.aiAdvisor.config.permissions.events=false;});assert.equal(f.service.listReferenceSources().some(r=>r.kind==='report'),false);
});

test('interactive cards default enabled and explicit disable suppresses tools and fallback cards',async()=>{
 const f=fixture();f.transport.chat=async payload=>{f.calls.push(payload);return {text:'plain answer',toolCalls:[]};};
 await f.service.send('hello');assert.ok(f.calls[0].tools.some(t=>t.function.name==='present_card'));
 f.mutate(s=>{s.aiAdvisor.config.interactiveCards=false;s.aiAdvisor.proposals=[];});f.calls.length=0;
 await f.service.send('hello again');assert.equal(f.calls[0].tools.some(t=>t.function.name==='present_card'),false);assert.equal(f.service.getData().proposals.length,0);
});
