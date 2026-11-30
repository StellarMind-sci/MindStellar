import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createAdvisorConnection} from '../modules/ai-advisor-connection.mjs';
import {createDpapiVault} from '../../desktop/modules/vault.mjs';
import {createChatGptAuth} from '../../desktop/modules/chatgpt-auth.mjs';
import {secureProviderFetch} from '../../desktop/modules/network.mjs';

const subscriptionAccess = crypto.randomUUID();
const subscriptionRefresh = crypto.randomUUID();
const speechCredential = crypto.randomUUID();
const owned=fileURLToPath(new URL('../../tmp/',import.meta.url));
const KEY = crypto.randomUUID();
function activeRecord(saved){
 assert.equal(saved?.version,2,'registry snapshots must use version 2');
 assert.ok(Array.isArray(saved.records),'registry snapshots must contain connection records');
 assert.ok(saved.activeConnectionId,'registry snapshots must identify the active connection');
 const active=saved.records.find(row=>row.connectionId===saved.activeConnectionId);
 assert.ok(active?.record,'the active connection must have a persisted record');
 return active.record;
}
async function moduleAt(name){return import(name==='providers'?'../modules/ai-provider-client.mjs':name==='background'?'../modules/ai-advisor-background.mjs':'../../desktop/modules/'+name+'.mjs');}
async function fixture(t,handler){
 const seen=[],server=createServer(async(req,res)=>{const parts=[];for await(const chunk of req)parts.push(chunk);const raw=Buffer.concat(parts).toString('utf8'),entry={url:req.url,headers:req.headers,raw,body:raw.startsWith('{')?JSON.parse(raw):null};seen.push(entry);res.setHeader('Content-Type','application/json');try{res.end(JSON.stringify(await handler(entry,res,req)));}catch{res.statusCode=500;res.end('{}');}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));return {url:'http://127.0.0.1:'+server.address().port,seen,server};
}
async function setup(t,options={}){
 const dataDir=await fs.mkdtemp(path.join(owned,'provider-qa-')),logs=[];
 const auth=createChatGptAuth({vault:createDpapiVault({dataDir:path.join(dataDir,'oauth')}),fetch:options.authFetch,openBrowser:options.openAuthBrowser??(async()=>{})});
 const connection=createAdvisorConnection({vault:createDpapiVault({dataDir}),auth,fetch:options.providerFetch??secureProviderFetch,persistent:true,runtime:'desktop',tickMs:options.tickMs??1000,notify:options.notify});
 t.after(async()=>{await connection.close();assert.equal(path.dirname(dataDir),path.resolve(owned));await fs.rm(dataDir,{recursive:true,force:true});});
 const call=async(action,payload={})=>{try{return {status:200,data:await connection.request({action,payload})};}catch(error){return {status:error.code==='not_configured'?409:error.status??400,data:{error:error.code??error.message}};}};
 return {call,dataDir,logs,connection};
}
const tool={name:'propose_task',description:'Preview only',parameters:{type:'object',properties:{title:{type:'string'}},required:['title']}};
const oaiReply={choices:[{message:{content:'review',tool_calls:[{id:'call-1',type:'function',function:{name:'propose_task',arguments:'{"title":"read"}'}}]}}],usage:{prompt_tokens:4,completion_tokens:2,total_tokens:6}};
const backgroundReply={choices:[{message:{content:'review',tool_calls:[{id:'call-1',type:'function',function:{name:'task_create',arguments:'{"title":"read"}'}}]}}],usage:{prompt_tokens:4,completion_tokens:2,total_tokens:6}};
async function until(check,timeout=15000){const deadline=Date.now()+timeout;while(Date.now()<deadline){const value=await check();if(value)return value;await new Promise(resolve=>setTimeout(resolve,25));}assert.fail('Expected condition did not become true');}
test('chat HTTP failures distinguish credentials, permissions, missing model and rate limits',async()=>{
 const {createProviderClient}=await moduleAt('providers');
 for(const [status,code]of [[401,'provider_credentials_rejected'],[403,'provider_permission_denied'],[404,'provider_model_not_found'],[429,'provider_rate_limited']]){
  const provider=createProviderClient({fetch:async()=>Response.json({error:{message:KEY}},{status})});
  await assert.rejects(provider.chat({providerId:'openai',protocol:'openai',baseUrl:'https://api.openai.com/v1',model:'m'},{apiKey:KEY},{messages:[]}),e=>e.code===code&&!e.message.includes(KEY));
 }
});

test('subscription authorization stays encrypted and disconnect revokes its account session',async t=>{
 const {generateKeyPair,exportJWK,SignJWT}=await import('jose');const {privateKey,publicKey}=await generateKeyPair('RS256');const key={...await exportJWK(publicKey),kid:'fixture'};let authUrl,revoked=false;
 const s=await setup(t,{openAuthBrowser:async value=>{authUrl=new URL(value);},authFetch:async(url,init)=>{
  if(url.endsWith('openid-configuration'))return Response.json({issuer:'https://auth.openai.com',jwks_uri:'https://auth.openai.com/jwks',revocation_endpoint:'https://auth.openai.com/revoke'});
  if(url.endsWith('/jwks'))return Response.json({keys:[key]});
  if(url.endsWith('/revoke')){revoked=new URLSearchParams(init.body).get('token')===subscriptionRefresh;return new Response('',{status:200});}
  const token=await new SignJWT({nonce:authUrl.searchParams.get('nonce')}).setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer('https://auth.openai.com').setAudience('oaiapp_fixture').setSubject('learner').setIssuedAt().setExpirationTime('1h').sign(privateKey);
  return Response.json({id_token:token,access_token:subscriptionAccess,refresh_token:subscriptionRefresh,token_type:'Bearer',expires_in:3600,scope:'openid resource.invoke chatgpt.tokens.use.direct offline_access'});
 },providerFetch:async(url,init)=>{assert.equal(init.headers.Authorization,'Bearer ' + subscriptionAccess);return Response.json({models:[{slug:'m',display_name:'Model',visibility:'list'}]});}});
 await s.call('authBegin');const callback=new URL(authUrl.searchParams.get('redirect_uri'));for(const [k,v]of Object.entries({state:authUrl.searchParams.get('state'),code:'fixture',client_id:'oaiapp_fixture'}))callback.searchParams.set(k,v);assert.equal((await fetch(callback)).status,200);
 const status=(await s.call('authStatus')).data;const config={providerId:'openai',model:'m',authMode:'chatgpt',accountId:status.activeAccountId};
 assert.equal((await s.call('configure',{config})).status,200);assert.equal((await s.call('listModels',{config})).data.models[0].id,'m');
 const encrypted=await fs.readFile(path.join(s.dataDir,'oauth','advisor.dpapi'));assert.equal(encrypted.includes(Buffer.from(subscriptionAccess)),false);assert.equal(JSON.stringify(status).includes(subscriptionAccess),false);
 await s.call('disconnect');assert.equal(revoked,true);assert.equal((await s.call('authStatus')).data.accounts[0].signedIn,false);
});

test('ChatGPT config cannot use another provider or store a token; account catalogs and Responses require completion',async()=>{
  const {normalizeProviderConfig}=await import('../modules/ai-provider-catalog.mjs');
  const config=normalizeProviderConfig({providerId:'openai',authMode:'chatgpt',accountId:'registration-1',model:'allowed-model'});
  assert.equal(config.accountId,'registration-1');assert.throws(()=>normalizeProviderConfig({providerId:'deepseek',authMode:'chatgpt'}));
  const {createProviderClient}=await moduleAt('providers');let complete=true;const requests=[];
  const provider=createProviderClient({fetch:async(url,init)=>{requests.push({url,init});if(url.endsWith('/models'))return Response.json({models:[{slug:'allowed-model',display_name:'Account model',visibility:'list'},{slug:'hidden',visibility:'hidden'}]});
    const response={status:'completed',output:[{type:'message',content:[{type:'output_text',text:'Hello'}]}],usage:{input_tokens:2,output_tokens:1,total_tokens:3}};
    return new Response('data: '+JSON.stringify(complete?{type:'response.completed',response}:{type:'response.output_text.delta',delta:'partial'})+'\n\n',{headers:{'Content-Type':'text/event-stream'}});
  }});
  assert.deepEqual((await provider.listModels(config,{apiKey:KEY})).models,[{id:'allowed-model',name:'Account model'}]);
  assert.equal((await provider.chat(config,{apiKey:KEY},{messages:[{role:'user',content:'hi'}]})).text,'Hello');
  assert.equal(requests.at(-1).url,'https://api.openai.com/v1/responses');const body=JSON.parse(requests.at(-1).init.body);assert.equal(body.store,false);assert.equal(body.stream,true);
  complete=false;await assert.rejects(provider.chat(config,{apiKey:KEY},{messages:[]}),/provider_stream_incomplete/);
});

test('built-in authorization actions work before model configuration and cancellation closes the callback',async t=>{
  let authUrl;const s=await setup(t,{openAuthBrowser:async value=>{authUrl=new URL(value);}});
  assert.equal((await s.call('authBegin')).data.status,'pending');assert.equal(authUrl.hostname,'auth.openai.com');
  assert.equal((await s.call('authCancel')).data.status,'cancelled');assert.equal((await s.call('authStatus')).data.accounts.length,0);
});
test('provider normalization accepts settings maxTokens but rejects exact secret fields', async () => {
  const { normalizeProviderConfig }=await import('../modules/ai-provider-catalog.mjs');
  const config={providerId:'deepseek',model:'deepseek-chat',baseUrl:'https://api.deepseek.com',region:null,protocol:'openai',authMode:'apiKey',maxTokens:1200};
  assert.equal(normalizeProviderConfig(config).maxTokens,1200);
  for(const name of ['apiKey','api_key','key','credential','sessionToken','accessToken','refreshToken','secret','authorization','password'])assert.throws(()=>normalizeProviderConfig({...config,[name]:'must-not-persist'}),/secret_in_config/);
});
test('secure provider fetch supports hostname lookup with a pinned real localhost fixture', async t => {
  const f = await fixture(t, () => ({ data: [{ id: 'localhost-model' }] }));
  const { secureProviderFetch } = await moduleAt('network');
  const url = f.url.replace('127.0.0.1', 'localhost') + '/v1/models';
  const response = await secureProviderFetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data[0].id, 'localhost-model');
  assert.match(f.seen[0].headers.host, /^localhost:/);
  assert.equal(f.seen[0].headers.authorization, `Bearer ${KEY}`);
});
test('DPAPI vault encrypts at rest, survives recreation and clears credentials', async t => {
  const { createDpapiVault } = await moduleAt('vault');
  const dir = await fs.mkdtemp(path.join(owned, '.test-vault-'));
  t.after(async () => { assert.equal(path.dirname(dir), path.resolve(owned)); await fs.rm(dir, { recursive: true, force: true }); });
  const first = createDpapiVault({ dataDir: dir });
  await first.save({ credential: { apiKey: KEY }, config: { providerId: 'openai' } });
  const bytes = await fs.readFile(path.join(dir, 'advisor.dpapi'));
  assert.equal(bytes.includes(Buffer.from(KEY)), false);
  assert.equal((await createDpapiVault({ dataDir: dir }).load()).credential.apiKey, KEY);
  await first.clear(); assert.equal((await first.load()), null);
});

test('real custom OAI configure/models/test/chat lifecycle preserves canonical tools and usage', async t => {
  const f = await fixture(t, x => x.url.endsWith('/models') ? { data: [{ id: 'fixture-model' }] } : oaiReply);
  const s = await setup(t);
  const config = { providerId: 'custom-openai', baseUrl: f.url + '/v1', model: 'fixture-model' };
  assert.equal((await s.call('configure', { config, credential: { apiKey: KEY } })).status, 200);
  const models = (await s.call('listModels')).data;
  assert.equal(models.models[0].id, 'fixture-model'); assert.equal(models.source, 'live');
  assert.equal((await s.call('testConnection')).data.ok, true);
  const answer = (await s.call('chat', { messages: [{ role: 'user', content: 'help' }], tools: [tool] })).data;
  assert.equal(answer.text, 'review'); assert.deepEqual(answer.toolCalls[0].arguments, { title: 'read' });
  assert.equal(answer.usage.totalTokens, 6); assert.equal(answer.usage.unit, 'tokens');
  const sent = f.seen.find(x => x.url.endsWith('/chat/completions') && x.body.tools?.length);
  assert.equal(sent.body.tools[0].function.name, 'propose_task'); assert.equal(sent.headers.authorization, `Bearer ${KEY}`);
  assert.equal(JSON.stringify((await s.call('status')).data).includes(KEY), false);
  assert.equal((await s.call('disconnect')).status, 200);
  assert.equal((await s.call('chat', { messages: [] })).status, 409);
  assert.equal(s.logs.join('').includes(KEY), false);
});

for (const protocol of ['anthropic', 'google']) test(`${protocol} maps tool definitions, replies and tool result history over HTTP`, async t => {
  const f = await fixture(t, x => {
    if(protocol==='anthropic'&&x.url.endsWith('/models/fixture-model'))return {id:'fixture-model',max_tokens:65536};
    if (x.url.includes('/models') && !x.url.includes(':generateContent')) return protocol === 'google' ? { models: [{ name: 'models/fixture-model', supportedGenerationMethods: ['generateContent'] }] } : { data: [{ id: 'fixture-model' }], has_more: false };
    return protocol === 'anthropic' ? { content: [{type:'text',text:'review'},{type:'tool_use',id:'call-1',name:'propose_task',input:{title:'read'}}],usage:{input_tokens:4,output_tokens:2} } : { candidates: [{content:{role:'model',parts:[{text:'review'},{functionCall:{id:'call-1',name:'propose_task',args:{title:'read'}},thoughtSignature:'signed-part'}]}}],usageMetadata:{promptTokenCount:4,candidatesTokenCount:2,totalTokenCount:6} };
  });
  const routeFetch = (url, opts) => { const u = new URL(url); return fetch(f.url + u.pathname + u.search, opts); };
  const s = await setup(t, { providerFetch: routeFetch });
  const providerId = protocol === 'google' ? 'google' : 'anthropic';
  await s.call('configure', { config: { providerId, model: 'fixture-model' }, credential: { apiKey: KEY } });
  assert.equal((await s.call('listModels')).data.models[0].id, 'fixture-model');
  const answer = (await s.call('chat', { messages:[{role:'system',content:'safe'},{role:'user',content:'help'}],tools:[tool] })).data;
  assert.deepEqual(answer.toolCalls[0].arguments, {title:'read'});
  await s.call('chat', {messages:[{role:'assistant',content:answer.text,toolCalls:answer.toolCalls},{role:'tool',tool_call_id:'call-1',name:'propose_task',content:'preview created'}],tools:[tool]});
  const sent = f.seen.filter(x => x.body && !x.url.endsWith('/models')).at(-1);
  if (protocol === 'anthropic') {
    assert.equal(sent.body.tools[0].input_schema.type, 'object');
    assert.equal(sent.body.messages[1].content[0].type, 'tool_result');
    assert.equal(sent.headers['x-api-key'], KEY);
  } else {
    assert.equal(sent.body.tools[0].functionDeclarations[0].name, 'propose_task');
    assert.equal(sent.body.contents[1].parts[0].functionResponse.name, 'propose_task');
    assert.equal(sent.body.contents[0].parts[1].thoughtSignature, 'signed-part');
    assert.equal(sent.headers['x-goog-api-key'], KEY); assert.equal(sent.url.includes(KEY), false);
  }
});

test('official providers, regions and local models route only to their selected protocol', async t => {
  const f = await fixture(t, x => x.url.endsWith('/models') ? {data:[{id:'fixture-model'}]} : oaiReply);
  const origins = [];
  const s = await setup(t, { providerFetch: (url, opts) => { const u=new URL(url); origins.push(u.origin); return fetch(f.url+u.pathname+u.search,opts); } });
  for (const [providerId, region, origin] of [['openai',null,'https://api.openai.com'],['deepseek',null,'https://api.deepseek.com'],['zai','global','https://api.z.ai'],['zai','cn','https://open.bigmodel.cn'],['openrouter',null,'https://openrouter.ai']]) {
    const r=await s.call('configure',{config:{providerId,region,model:'fixture-model'},credential:KEY}); assert.equal(r.status,200);
    assert.equal((await s.call('chat',{messages:[{role:'user',content:'help'}]})).data.text,'review'); assert.equal(origins.at(-1),origin);
  }
  for (const providerId of ['ollama','lmstudio','vllm','custom-openai','custom-anthropic']) {
    assert.equal((await s.call('configure',{config:{providerId,baseUrl:f.url+'/v1',model:'fixture-model'}})).status,200);
    assert.equal((await s.call('listModels')).data.models[0].id,'fixture-model');
  }
});

test('usage reports real balance/key limits or explicit unsupported, never invented quota', async t => {
  const f = await fixture(t, x => x.url.endsWith('/user/balance') ? {is_available:true,balance_infos:[{currency:'USD',total_balance:'12.50',granted_balance:'2',topped_up_balance:'10.50'}]} : {data:{usage:3,limit:10,limit_remaining:7,limit_reset:'monthly'}});
  const s=await setup(t,{providerFetch:(url,opts)=>{const u=new URL(url);return fetch(f.url+u.pathname+u.search,opts);}});
  await s.call('configure',{config:{providerId:'deepseek',model:'m'},credential:KEY});
  const balance=(await s.call('usage')).data; assert.equal(balance.status,'available'); assert.equal(balance.entries[0].value,12.5); assert.equal(balance.entries[0].unit,'USD'); assert.ok(balance.observedAt); assert.match(balance.source,/deepseek/);
  await s.call('configure',{config:{providerId:'openrouter',model:'m'},credential:KEY});
  const usage=(await s.call('usage')).data; assert.equal(usage.entries.find(x=>x.kind==='key_limit_remaining').value,7); assert.equal(usage.window,'monthly');
  await s.call('configure',{config:{providerId:'openai',model:'m'},credential:KEY});
  const unsupported=(await s.call('usage')).data; assert.equal(unsupported.status,'unsupported'); assert.equal(unsupported.entries.length,0); assert.ok(unsupported.source); assert.ok(unsupported.unit); assert.ok(unsupported.window);
});

test('secrets, upstream errors, subscription auth and endpoint switching never leak or bypass policy', async t => {
  const f=await fixture(t,(_x,res)=>{res.statusCode=401;return {error:{message:KEY}};}); const s=await setup(t);
  for (const config of [{providerId:'openai',authMode:'subscription'},{providerId:'custom-openai',baseUrl:'http://169.254.169.254/v1'},{providerId:'custom-openai',baseUrl:'https://a.example/v1?key=bad'},{providerId:'openai',apiKey:KEY}]) assert.equal((await s.call('configure',{config,credential:KEY})).status,400);
  await s.call('configure',{config:{providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'},credential:KEY});
  const failed=await s.call('chat',{messages:[{role:'user',content:'help'}]}); assert.equal(failed.status,502); assert.equal(JSON.stringify(failed.data).includes(KEY),false);
  assert.equal((await s.call('chat',{config:{providerId:'openai'},messages:[]})).status,400);
  assert.equal(s.logs.join('').includes(KEY),false);
});

test('STT only uses separately configured endpoint and credential', async t => {
  const f=await fixture(t,x=>{assert.match(x.headers['content-type'],/multipart\/form-data/);assert.equal(x.headers.authorization,'Bearer stt-only');assert.match(x.raw,/fixture-audio/);return {text:'transcribed'};});
  const s=await setup(t);
  await s.call('configure',{config:{providerId:'ollama',model:'m',stt:{endpoint:f.url+'/transcribe',model:'speech'}},credential:{apiKey:KEY,sttApiKey:'stt-only'}});
  const r=await s.call('transcribe',{audioBase64:Buffer.from('fixture-audio').toString('base64'),mimeType:'audio/wav'});assert.equal(r.data.text,'transcribed');
  assert.equal(f.seen[0].raw.includes(KEY),false);
  assert.equal((await s.call('transcribe',{audioBase64:'not base64',mimeType:'audio/wav'})).status,400);
});

test('pure background projection respects category permissions and is trigger-evaluator compatible', async () => {
  const { createBackgroundWorker }=await moduleAt('background');
  const state={tasks:[{id:'t1',title:'read'}],sleepRecords:[{note:'private-health'}],settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:{config:{permissions:{learning:true,health:false},autonomy:{enabled:false}},jobs:[],messages:[{content:'unrelated-history'}]},apiKey:KEY};
  const before=JSON.stringify(state);let evaluated;
  const worker=createBackgroundWorker({evaluate:(snapshot,input)=>{evaluated={snapshot,input};return [{id:'trigger-1',prompt:'review',kind:'scheduled',jobId:'j1'}];}});
  const snapshot=worker.snapshot({state,jobs:[{id:'j1'}],enabled:true});
  const plans=worker.evaluate(snapshot,{now:'2026-10-07T10:00:00Z',events:['task.completed']});
  assert.equal(plans[0].id,'trigger-1');assert.equal(evaluated.snapshot.aiAdvisor.jobs[0].id,'j1');
  assert.equal(snapshot.state.tasks[0].title,'read');assert.equal(snapshot.state.sleepRecords,undefined);
  assert.equal(JSON.stringify(snapshot).includes(KEY),false);assert.equal(JSON.stringify(snapshot).includes('unrelated-history'),false);
  assert.equal(JSON.stringify(state),before);
});

test('background persona projection retains identity and only twelve permission-safe text messages', async () => {
  const {createBackgroundWorker}=await moduleAt('background');const worker=createBackgroundWorker();
  const messages=Array.from({length:15},(_,i)=>({id:'m'+i,role:i%2?'assistant':'user',content:'learning-'+i,text:'learning-'+i,contextCategories:['learning'],references:[]}));
  messages.push(
    {role:'assistant',content:'private-health-history',contextCategories:['health']},
    {role:'user',content:'mixed-health-history',contextCategories:['learning','health']},
    {role:'assistant',content:'legacy-without-categories'},
    {role:'assistant',content:'unknown-category',contextCategories:['legacy']},
    {role:'system',content:'old-system-message',contextCategories:['learning']},
    {role:'assistant',content:'binary-attachment',contextCategories:['learning'],audio:{data:'untrusted-binary'}},
    {role:'user',content:'report-reference-history',contextCategories:['learning'],references:[{data:'private-reference'}]},
    {role:'user',content:'secret-bearing-message',contextCategories:['learning'],apiKey:KEY},
    {role:'assistant',content:'unknown-metadata-history',contextCategories:['learning'],metadata:{legacy:true}},
    {role:'assistant',content:new Blob(['binary']),contextCategories:['learning']},
    {role:'assistant',content:'data:audio/webm;base64,AAAA',contextCategories:['learning']}
  );
  const state={aiAdvisor:{config:{advisorName:'小星',style:'personal',customStyles:[{id:'personal',name:'循证同伴',prompt:'CUSTOM_PERSONA_HINT',apiKey:KEY}],systemPrompt:'PERSONA_SYSTEM_HINT',permissions:{learning:true,health:false},voice:{private:'not projected'},connection:{private:'not projected'},autonomy:{enabled:false}},messages,proposals:[{private:'not projected'}]}};
  const before=messages.length;const snapshot=worker.snapshot({state,enabled:true});const config=snapshot.state.aiAdvisor.config;
  assert.equal(config.advisorName,'小星');assert.equal(config.style,'personal');assert.equal(config.systemPrompt,'PERSONA_SYSTEM_HINT');
  assert.deepEqual(config.customStyles,[{id:'personal',name:'循证同伴',prompt:'CUSTOM_PERSONA_HINT'}]);
  assert.equal(config.voice,undefined);assert.equal(config.connection,undefined);assert.equal(snapshot.state.aiAdvisor.proposals,undefined);
  assert.equal(snapshot.state.aiAdvisor.messages.length,12);
  assert.deepEqual(snapshot.state.aiAdvisor.messages.map(message=>message.content),['learning-3','learning-4','learning-5','learning-6','learning-7','learning-8','learning-9','learning-10','learning-11','learning-12','learning-13','learning-14']);
  for(const message of snapshot.state.aiAdvisor.messages){assert.deepEqual(Object.keys(message).sort(),['content','contextCategories','role']);assert.deepEqual(message.contextCategories,['learning']);}
  assert.equal(JSON.stringify(snapshot).includes(KEY),false);assert.equal(messages.length,before);
  const {projectAdvisorHistory,buildAdvisorBackgroundMessages}=await moduleAt('background');
  assert.equal(typeof projectAdvisorHistory,'function');assert.equal(typeof buildAdvisorBackgroundMessages,'function');
  const built=buildAdvisorBackgroundMessages(snapshot,{prompt:'background review'});
  assert.equal(built.length,14);assert.match(built[0].content,/小星/);assert.match(built[0].content,/CUSTOM_PERSONA_HINT/);assert.match(built[0].content,/PERSONA_SYSTEM_HINT/);assert.match(built[0].content,/NO_ACTION/);
  assert.deepEqual(worker.messages(snapshot,{prompt:'background review'}),built);
  config.permissions.learning=false;
  assert.deepEqual(projectAdvisorHistory(snapshot.state.aiAdvisor.messages,config.permissions),[]);
  assert.equal(buildAdvisorBackgroundMessages(snapshot,{prompt:'revoked'}).length,2,'old snapshot history must be rechecked against current permissions');
});

test('background persona snapshot still enforces the one MiB projection limit', async () => {
  const {createBackgroundWorker}=await moduleAt('background');const worker=createBackgroundWorker();
  assert.throws(()=>worker.snapshot({enabled:true,state:{tasks:[{id:'big',title:'x'.repeat(1024*1024)}],aiAdvisor:{config:{permissions:{learning:true}}}}}),/snapshot.*large/);
});

test('background persona and safe prior history reach the real in-app model HTTP request', {timeout:60000}, async t => {
  const f=await fixture(t,()=>({choices:[{message:{content:'NO_ACTION'}}]}));const s=await setup(t,{tickMs:25});
  const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};await s.call('configure',{config,credential:KEY});
  const state={aiAdvisor:{config:{advisorName:'小星',style:'personal',customStyles:[{id:'personal',name:'循证同伴',prompt:'CUSTOM_PERSONA_HINT'}],systemPrompt:'PERSONA_SYSTEM_HINT',permissions:{learning:true,health:false},autonomy:{enabled:false}},messages:[
    {role:'user',content:'safe learning history',contextCategories:['learning']},
    {role:'assistant',content:'private health history',contextCategories:['health']},
    {role:'assistant',content:'legacy history without categories'}
  ]}};
  await s.call('syncBackground',{state,config,enabled:true,jobs:[{id:'persona-job',title:'Review',prompt:'same advisor review',status:'active',schedule:{type:'once',at:new Date(0).toISOString()}}]});
  await until(()=>f.seen.length===1,30000);
  const sent=f.seen[0].body.messages;
  assert.match(sent[0].content,/小星/);assert.match(sent[0].content,/CUSTOM_PERSONA_HINT/);assert.match(sent[0].content,/PERSONA_SYSTEM_HINT/);assert.match(sent[0].content,/NO_ACTION/);
  assert.equal(sent.length,3);assert.deepEqual(sent[1],{role:'user',content:'safe learning history'});assert.match(sent[2].content,/same advisor review/);
  assert.doesNotMatch(JSON.stringify(sent),/private health history|legacy history without categories/);
});

for(const kind of ['event','interval','condition'])test(`autonomy tool intersection rejects mixed outside-list replies for ${kind}`, {timeout:60000}, async t => {
  const f=await fixture(t,()=>({choices:[{message:{content:'must not become a task proposal',tool_calls:[
    {id:'denied-task',type:'function',function:{name:'task_create',arguments:'{"title":"not permitted autonomously"}'}},
    {id:'allowed-reminder',type:'function',function:{name:'reminder',arguments:'{"text":"allowed reminder"}'}}
  ]}}],usage:{prompt_tokens:4,completion_tokens:2,total_tokens:6}}));
  const s=await setup(t,{tickMs:25});const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};await s.call('configure',{config,credential:KEY});
  const state={tasks:[],goals:{dailyHours:1},sessions:[],aiAdvisor:{config:{permissions:{learning:true,health:true},capabilities:['task_create','reminder'],autonomy:{enabled:true,frequency:kind==='interval'?'interval':'events',events:['task.completed'],conditions:kind==='condition'?[{type:'daily-goal-below',thresholdPercent:50,before:'23:59'}]:[],capabilities:['reminder','sleep_create'],timeWindow:{start:'00:00',end:'23:59'},budget:{maxRunsPerDay:1,maxTokensPerDay:null}}}}};
  await s.call('syncBackground',{state,config,jobs:[],enabled:true,events:kind==='event'?[{id:'limited-event',type:'task.completed',createdAt:new Date().toISOString()}]:[]});
  let row;await until(async()=>{row=(await s.call('pollBackground')).data.results?.[0];return row;},30000);
  assert.equal(row.kind,kind);
  assert.deepEqual(f.seen[0].body.tools.map(tool=>tool.function.name),['reminder'],'the model must not receive globally allowed task tools or autonomy-only globally denied health tools');
  assert.equal(row.status,'failed');assert.equal(row.error,'background_tool_denied');assert.equal(row.text,'');assert.deepEqual(row.toolCalls,[]);
  assert.equal(row.usage.totalTokens,6,'a rejected proposal still consumed real tokens');assert.deepEqual(state.tasks,[]);
});

test('autonomy tool intersection permits an authorized reminder result', {timeout:60000}, async t => {
  const f=await fixture(t,()=>({choices:[{message:{content:'review reminder',tool_calls:[{id:'r1',type:'function',function:{name:'reminder',arguments:'{"text":"take a break"}'}}]}}]}));
  const s=await setup(t,{tickMs:25});const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};await s.call('configure',{config,credential:KEY});
  const state={aiAdvisor:{config:{permissions:{learning:true},capabilities:['task_create','reminder'],autonomy:{enabled:true,frequency:'events',events:['task.completed'],conditions:[],capabilities:['reminder'],timeWindow:{start:'00:00',end:'23:59'}}}}};
  await s.call('syncBackground',{state,config,jobs:[],enabled:true,events:[{id:'reminder-event',type:'task.completed',createdAt:new Date().toISOString()}]});
  let row;await until(async()=>{row=(await s.call('pollBackground')).data.results?.[0];return row;},30000);
  assert.deepEqual(f.seen[0].body.tools.map(tool=>tool.function.name),['reminder']);assert.equal(row.status,'ready');assert.equal(row.toolCalls[0].name,'reminder');assert.deepEqual(row.toolCalls[0].arguments,{text:'take a break'});
});

test('explicit job tools retain global capabilities despite a narrower autonomy list', {timeout:60000}, async t => {
  const f=await fixture(t,()=>({choices:[{message:{content:'review task',tool_calls:[{id:'t1',type:'function',function:{name:'task_create',arguments:'{"title":"job task"}'}}]}}]}));
  const s=await setup(t,{tickMs:25});const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};await s.call('configure',{config,credential:KEY});
  const state={aiAdvisor:{config:{permissions:{learning:true},capabilities:['task_create','reminder'],autonomy:{enabled:false,capabilities:['reminder']}}}};
  await s.call('syncBackground',{state,config,enabled:true,jobs:[{id:'global-job',title:'Review',prompt:'review',status:'active',schedule:{type:'once',at:new Date(0).toISOString()}}]});
  let row;await until(async()=>{row=(await s.call('pollBackground')).data.results?.[0];return row;},30000);
  assert.deepEqual(f.seen[0].body.tools.map(tool=>tool.function.name),['task_create','reminder']);assert.equal(row.status,'ready');assert.equal(row.kind,'job');assert.equal(row.toolCalls[0].name,'task_create');
});

test('in-app scheduled chat persists a minimal encrypted snapshot and queues preview results only', async t => {
  const f=await fixture(t,()=>backgroundReply);const s=await setup(t,{tickMs:25});
  const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'fixture-model'};
  await s.call('configure',{config,credential:KEY});
  const state={tasks:[{id:'task-1',title:'read'}],aiAdvisor:{config:{permissions:{learning:true},autonomy:{enabled:false}}}};
  const snapshot=JSON.stringify(state);
  const synced=await s.call('syncBackground',{state,config,jobs:[{id:'j1',title:'Review',prompt:'review tasks',status:'active',schedule:{type:'once',at:new Date(Date.now()-1000).toISOString()}}],enabled:true});
  assert.equal(synced.status,200);assert.equal(synced.data.backgroundRunning,true);
  await until(()=>f.seen.length===1);
  let batch;await until(async()=>{batch=(await s.call('pollBackground')).data;return batch.results?.length;});
  assert.equal(batch.results[0].requiresApproval,true);assert.equal(batch.results[0].toolCalls[0].name,'task_create');assert.equal(batch.results[0].jobId,'j1');
  assert.equal(JSON.stringify(state),snapshot);
  assert.equal((await s.call('pollBackground')).data.results[0].id,batch.results[0].id);
  assert.equal((await s.call('pollBackground',{ackIds:[batch.results[0].id]})).data.results.length,0);
  assert.equal((await s.call('pollBackground',{ackIds:[batch.results[0].id]})).data.results.length,0);
  const vault=await fs.readFile(path.join(s.dataDir,'advisor.dpapi'));assert.equal(vault.includes(Buffer.from('task-1')),false);assert.equal(vault.includes(Buffer.from(KEY)),false);
  await new Promise(resolve=>setTimeout(resolve,100));assert.equal(f.seen.length,1);
});
test('failed explicit jobs never emit job.executed', {timeout:60000}, async t => {
  const f=await fixture(t,(_entry,res)=>{res.statusCode=503;return {error:'fixture unavailable'};});
  const s=await setup(t,{tickMs:25});const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};
  await s.call('configure',{config,credential:KEY});
  const state={aiAdvisor:{config:{permissions:{learning:true},autonomy:{enabled:true,frequency:'events',events:['job.executed'],conditions:[],timeWindow:{start:'00:00',end:'23:59'}}}}};
  await s.call('syncBackground',{state,config,jobs:[{id:'failed-job',title:'Review',prompt:'review',status:'active',schedule:{type:'once',at:new Date(0).toISOString()}}],enabled:true});
  const {createDpapiVault}=await moduleAt('vault');const vault=createDpapiVault({dataDir:s.dataDir});
  let stored;
  try{await until(async()=>{stored=activeRecord(await vault.load());return stored.background.state.aiAdvisor.jobs[0].lastRunAt;},30000);}
  catch{const observed=await s.call('pollBackground');assert.fail(JSON.stringify({fixtureRequests:f.seen.length,errorCodes:s.logs.map(entry=>entry.code),persistedActivities:stored?.background?.state.aiAdvisor.activity.length,memoryStatuses:observed.data.results?.map(row=>({status:row.status,error:row.error}))}));}
  assert.deepEqual(stored.background.events,[]);assert.equal(stored.queue[0].status,'failed');assert.equal(stored.queue[0].error,'provider_failed');assert.equal(stored.queue[0].jobEventId,undefined);
  await s.call('pollBackground');assert.equal(f.seen.length,1);
});

for(const kind of ['interval','condition'])test(`autonomous ${kind} checks never emit job.executed`, {timeout:60000}, async t => {
  const f=await fixture(t,()=>({choices:[{message:{content:'NO_ACTION'}}]}));const s=await setup(t,{tickMs:25});
  const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};await s.call('configure',{config,credential:KEY});
  const state={goals:{dailyHours:1},sessions:[],aiAdvisor:{config:{permissions:{learning:true},autonomy:{enabled:true,frequency:kind==='interval'?'both':'events',events:['job.executed'],intervalMinutes:60,conditions:kind==='condition'?[{type:'daily-goal-below',thresholdPercent:50,before:'23:59'}]:[],timeWindow:{start:'00:00',end:'23:59'},budget:{maxRunsPerDay:1,maxTokensPerDay:null}}}}};
  await s.call('syncBackground',{state,config,jobs:[],enabled:true});
  const {createDpapiVault}=await moduleAt('vault');const vault=createDpapiVault({dataDir:s.dataDir});
  let stored;await until(async()=>{stored=activeRecord(await vault.load());return stored.background.state.aiAdvisor.activity.length;},30000);
  assert.equal(stored.background.state.aiAdvisor.activity[0].kind,kind);assert.deepEqual(stored.background.events,[]);assert.deepEqual(stored.queue,[]);
  await s.call('pollBackground');assert.equal(f.seen.length,1);
});

test('STT MIME parser rejects CRLF, unknown parameters and malformed codec values before HTTP', async t => {
  const f=await fixture(t,()=>({text:'not reached'}));const s=await setup(t);
  await s.call('configure',{config:{providerId:'ollama',model:'m',stt:{endpoint:f.url+'/speech'}},credential:{sttApiKey:'speech-only'}});
  for(const mimeType of ['audio/webm;codecs=opus\r\nX-Injected: yes','audio/webm;filename=steal','audio/webm;codecs="opus','audio/webm;codecs=opus;CODECS=vorbis','text/html','audio/webm;rate=0','audio/webm;codecs=opus;']){
    assert.equal((await s.call('transcribe',{audioBase64:Buffer.from('voice').toString('base64'),mimeType})).status,400,mimeType);
  }
  assert.equal(f.seen.length,0);
});

test('blank configure retains same-provider credentials while provider/endpoint changes never inherit them', async t => {
  const f=await fixture(t,()=>oaiReply);const other=await fixture(t,()=>oaiReply);const s=await setup(t);
  const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};
  const configured=await s.call('configure',{config,credential:{apiKey:KEY}});assert.equal(configured.status,200);assert.ok(configured.data.connectionId);
  const editConfig={...config,connectionId:configured.data.connectionId};
  assert.equal((await s.call('configure',{config:{...editConfig,model:'m2'}})).status,200);
  await s.call('chat',{messages:[{role:'user',content:'help'}]});assert.equal(f.seen.at(-1).headers.authorization,`Bearer ${KEY}`);
  assert.equal((await s.call('configure',{config:{...editConfig,stt:{endpoint:other.url+'/speech',model:'voice'}},credential:{sttApiKey:speechCredential}})).status,200);
  await s.call('chat',{messages:[{role:'user',content:'help'}]});assert.equal(f.seen.at(-1).headers.authorization,`Bearer ${KEY}`);
  assert.equal((await s.call('configure',{config:{...editConfig,baseUrl:other.url+'/v1'},credential:{apiKey:''}})).status,200);
  await s.call('chat',{messages:[{role:'user',content:'help'}]});assert.equal(other.seen.at(-1).headers.authorization,undefined);
  assert.equal((await s.call('configure',{config:editConfig,credential:KEY})).status,200);
  assert.equal((await s.call('configure',{config:{...editConfig,providerId:'vllm'}})).status,200);
  await s.call('chat',{messages:[{role:'user',content:'help'}]});assert.equal(f.seen.at(-1).headers.authorization,undefined);
  const status=(await s.call('status')).data;assert.equal(status.activeConnectionId,editConfig.connectionId);assert.equal(status.connections.length,1);
});

test('STT without its own key sends no model key and redirects never forward credentials', async t => {
  const target=await fixture(t,()=>({text:'must not reach target'}));
  const speech=await fixture(t,(_x,res)=>{res.statusCode=302;res.setHeader('Location',target.url+'/steal');return {};});
  const s=await setup(t);const config={providerId:'ollama',model:'m',stt:{endpoint:speech.url+'/speech',model:'voice'}};
  const configured=await s.call('configure',{config,credential:{apiKey:KEY}});assert.equal(configured.status,200);assert.ok(configured.data.connectionId);
  const audio={audioBase64:Buffer.from('voice').toString('base64'),mimeType:'audio/wav'};
  assert.equal((await s.call('transcribe',audio)).status,502);
  assert.equal(speech.seen[0].headers.authorization,undefined);assert.equal(target.seen.length,0);
  assert.equal((await s.call('configure',{config:{...config,connectionId:configured.data.connectionId},credential:{sttApiKey:'speech-only'}})).status,200);
  assert.equal((await s.call('transcribe',audio)).status,502);assert.equal(speech.seen.at(-1).headers.authorization,'Bearer speech-only');assert.equal(target.seen.length,0);
});

test('autonomy never runs before interval, outside its window or over configured budgets', async () => {
  const {createBackgroundWorker}=await moduleAt('background');const worker=createBackgroundWorker();
  const now=new Date('2026-10-07T11:00:00+09:00');
  const state={aiAdvisor:{config:{permissions:{learning:true},autonomy:{enabled:true,intervalMinutes:60,frequency:'interval',timeWindow:{start:'09:00',end:'22:00'},budget:{maxRunsPerDay:null,maxTokensPerDay:null}}},activity:[{type:'trigger',kind:'interval',createdAt:new Date(now.getTime()-60000).toISOString()}]}};
  assert.equal(worker.evaluate(worker.snapshot({state,enabled:true}),{now:'2026-10-07T11:00:00+09:00'}).length,0);
  state.aiAdvisor.activity=[];assert.equal(worker.evaluate(worker.snapshot({state,enabled:true}),{now:'2026-10-07T11:00:00+09:00'}).length,1);
  state.aiAdvisor.config.autonomy.budget.maxRunsPerDay=1;state.aiAdvisor.activity=[{type:'trigger',kind:'interval',createdAt:new Date(now.getTime()-7200000).toISOString()}];
  assert.equal(worker.evaluate(worker.snapshot({state,enabled:true}),{now:'2026-10-07T11:00:00+09:00'}).length,0);
  state.aiAdvisor.activity=[];assert.equal(worker.evaluate(worker.snapshot({state,enabled:true}),{now:'2026-10-07T23:00:00+09:00'}).length,0);
  state.aiAdvisor.config.autonomy.enabled=false;assert.equal(worker.evaluate(worker.snapshot({state,enabled:true}),{now:'2026-10-07T11:00:00+09:00'}).length,0);
});

test('permission revocation clears sensitive queued snapshots and persisted trigger activity deduplicates events', async t => {
  const f=await fixture(t,()=>backgroundReply);const s=await setup(t,{tickMs:25});
  const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};
  await s.call('configure',{config,credential:KEY});
  const state={tasks:[{id:'private-task',title:'sensitive'}],aiAdvisor:{config:{permissions:{learning:true},autonomy:{enabled:true,frequency:'events',events:['job.executed'],timeWindow:{start:'00:00',end:'23:59'}}}}};
  const events=[{id:'stable-event',type:'job.executed',createdAt:new Date(Date.now()-1000).toISOString()}];
  await s.call('syncBackground',{state,config,jobs:[],enabled:true,events});
  let result;await until(async()=>{result=(await s.call('pollBackground')).data.results?.[0];return result;});
  assert.equal(result.kind,'event');assert.match(JSON.stringify(result.snapshot),/private-task/);
  const {createDpapiVault}=await moduleAt('vault');const stored=activeRecord(await createDpapiVault({dataDir:s.dataDir}).load());
  assert.equal(stored.background.state.aiAdvisor.activity[0].type,'trigger');assert.equal(stored.background.state.aiAdvisor.activity[0].triggerId,'event:job.executed:stable-event');
  await s.call('syncBackground',{state,config,jobs:[],enabled:true,events});
  await new Promise(resolve=>setTimeout(resolve,100));assert.equal(f.seen.length,1);
  state.aiAdvisor.config.permissions.learning=false;
  await s.call('syncBackground',{state,config,jobs:[],enabled:true});
  assert.equal((await s.call('pollBackground')).data.results.length,0);
});

test('normal snapshot sync leaves foreground chat alive and merges pending stable events', {timeout:60000}, async t => {
  let release;const gate=new Promise(resolve=>{release=resolve;});const f=await fixture(t,async()=>{await gate;return oaiReply;});const s=await setup(t,{tickMs:25});
  const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};
  await s.call('configure',{config,credential:KEY});
  const state={tasks:[],aiAdvisor:{config:{permissions:{learning:true},autonomy:{enabled:false}}}};
  const event1={id:'pending-1',type:'task.completed',createdAt:new Date().toISOString()};
  const event2={id:'pending-2',type:'task.completed',createdAt:new Date().toISOString()};
  await s.call('syncBackground',{state,config,jobs:[],enabled:true,events:[event1]});
  const pending=s.call('chat',{messages:[{role:'user',content:'help'}]});await until(()=>f.seen.length===1);
  await s.call('syncBackground',{state:{...state,tasks:[{id:'changed',title:'changed'}]},config,jobs:[],enabled:true,events:[event2]});
  release();assert.equal((await pending).status,200);
  const {createDpapiVault}=await moduleAt('vault');const stored=activeRecord(await createDpapiVault({dataDir:s.dataDir}).load());
  assert.deepEqual(stored.background.events.map(x=>x.id),['pending-1','pending-2']);
});

test('health proposal snapshot keeps SP while model context never receives SP history', async () => {
  const {createBackgroundWorker}=await moduleAt('background');const worker=createBackgroundWorker();
  const snapshot=worker.snapshot({enabled:true,state:{sp:12,spHistory:[{secretBusiness:'sp-only-history'}],aiAdvisor:{config:{permissions:{health:true},notifications:{enabled:true}}}}});
  assert.equal(snapshot.state.sp,12);assert.equal(snapshot.state.spHistory[0].secretBusiness,'sp-only-history');
  assert.equal(JSON.stringify(worker.context(snapshot)).includes('sp-only-history'),false);
  assert.equal(snapshot.state.aiAdvisor.config.notifications.enabled,true);
});

test('consented OS notifier requests meaningful reminders but NO_ACTION stays quiet', {timeout:60000}, async t => {
  let silent=false;const f=await fixture(t,()=>silent?{choices:[{message:{content:'NO_ACTION'}}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}}:backgroundReply);
  const notices=[];const s=await setup(t,{tickMs:25,notify:async notice=>{notices.push(notice);return {status:'requested'};}});
  const config={providerId:'custom-openai',baseUrl:f.url+'/v1',model:'m'};await s.call('configure',{config,credential:KEY});
  const state={aiAdvisor:{config:{permissions:{learning:true},autonomy:{enabled:false},notifications:{enabled:true}}}};
  const job=id=>({id,title:'Review',prompt:'review',status:'active',schedule:{type:'once',at:new Date(0).toISOString()}});
  await s.call('syncBackground',{state,config,jobs:[job('notice-1')],enabled:true});
  let result;await until(async()=>{result=(await s.call('pollBackground')).data.results?.[0];return result?.notification?.status==='requested';});
  assert.equal(notices.length,1);assert.equal(JSON.stringify(notices[0]).includes(KEY),false);assert.match(f.seen[0].body.messages[0].content,/NO_ACTION/);
  await s.call('pollBackground',{ackIds:[result.id]});silent=true;
  await s.call('syncBackground',{state,config,jobs:[job('notice-2')],enabled:true});await until(()=>f.seen.length===2);
  const {createDpapiVault}=await moduleAt('vault');await until(async()=>Boolean(activeRecord(await createDpapiVault({dataDir:s.dataDir}).load()).background.state.aiAdvisor.jobs[0].lastRunAt));
  assert.equal((await s.call('pollBackground')).data.results.length,0);assert.equal(notices.length,1);
  state.aiAdvisor.config.notifications.enabled=false;silent=false;
  await s.call('syncBackground',{state,config,jobs:[job('notice-3')],enabled:true});await until(async()=>((await s.call('pollBackground')).data.results?.length??0)>0);assert.equal(notices.length,1);
});

test('models discovery handles official pagination and permits manual IDs when listing is unavailable', async t => {
  const f=await fixture(t,(x,res)=>{
    if(x.url.startsWith('/v1/models'))return x.url.includes('after_id=first')?{data:[{id:'second'}],has_more:false}:{data:[{id:'first'}],has_more:true,last_id:'first'};
    res.statusCode=404;return {};
  });
  const s=await setup(t,{providerFetch:(url,opts)=>{const u=new URL(url);return fetch(f.url+u.pathname+u.search,opts);}});
  await s.call('configure',{config:{providerId:'anthropic',model:'first'},credential:KEY});
  assert.deepEqual((await s.call('listModels')).data.models.map(x=>x.id),['first','second']);
  await s.call('configure',{config:{providerId:'zai',model:'manual'},credential:KEY});
  const manual=(await s.call('listModels')).data;assert.equal(manual.status,'unsupported');assert.equal(manual.manualAllowed,true);assert.deepEqual(manual.models,[]);
});
// Migrated provider and in-process lifecycle regressions.
