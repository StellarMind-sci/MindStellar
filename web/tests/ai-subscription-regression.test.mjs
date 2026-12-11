import test from 'node:test';
import assert from 'node:assert/strict';
import {createProviderClient} from '../modules/ai-provider-client.mjs';

const planCredential = crypto.randomUUID();

const config={providerId:'openai',authMode:'chatgpt',protocol:'openai',baseUrl:'https://api.openai.com/v1',model:'account-slug',maxTokens:123};
const credential={apiKey:planCredential};
const completed={type:'response.completed',response:{status:'completed',output:[{type:'message',content:[{type:'output_text',text:'你好'}]}],usage:{input_tokens:2,output_tokens:1,total_tokens:3}}};
const frame=event=>'event: '+event.type+'\r\ndata: '+JSON.stringify(event)+'\r\n\r\n';
const sse=events=>new Response(events.map(frame).join(''),{headers:{'Content-Type':'text/event-stream'}});

test('subscription request omits unsupported output limits and namespaces local functions',async()=>{
  let sent;
  const client=createProviderClient({fetch:async(url,init)=>{assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(init.headers.Authorization,'Bearer ' + planCredential);sent=JSON.parse(init.body);return sse([completed]);}});
  assert.equal((await client.chat(config,credential,{messages:[{role:'system',content:'Guide'},{role:'user',content:'Hello'}],tools:[{name:'task_create',parameters:{type:'object',properties:{}}}]})).text,'你好');
  assert.equal(sent.store,false);assert.equal(sent.stream,true);assert.equal(Object.hasOwn(sent,'max_output_tokens'),false);
  assert.equal(sent.instructions,'Guide');assert.deepEqual(sent.input,[{role:'user',content:'Hello'}]);
  assert.deepEqual(sent.tools,[{type:'namespace',name:'mindstellar',description:'MindStellar local tools',tools:[{type:'function',name:'task_create',description:'',parameters:{type:'object',properties:{}}}]}]);
});

test('HTTP admission retains structured subscription code, actual status, parameter and request ID without leaking secrets',async()=>{
  const client=createProviderClient({fetch:async()=>Response.json({error:{code:'subscription_sharing_unsupported_capability',param:'max_output_tokens',message:credential.apiKey}},{status:400,headers:{'x-request-id':'req-fixture'}})});
  await assert.rejects(client.chat(config,credential),e=>e.code==='subscription_sharing_unsupported_capability'&&e.status===400&&e.param==='max_output_tokens'&&e.requestId==='req-fixture'&&!JSON.stringify(e).includes(credential.apiKey));
});

test('detail-only admission failures preserve HTTP status without treating diagnostic text as a code',async()=>{
  const client=createProviderClient({fetch:async()=>Response.json({detail:credential.apiKey},{status:503,headers:{'x-request-id':'req-direct'}})});
  await assert.rejects(client.chat(config,credential),e=>e.code==='provider_failed'&&e.status===503&&e.requestId==='req-direct'&&e.bodyShape==='detail'&&!JSON.stringify(e).includes(credential.apiKey));
});

test('a terminal SSE usage failure is handled before an open response body reaches EOF',async()=>{
  let controller;const body=new ReadableStream({start(c){controller=c;c.enqueue(new TextEncoder().encode(frame({type:'response.failed',response:{error:{code:'subscription_sharing_usage_limit_exceeded'}}})));}});
  const client=createProviderClient({fetch:async()=>new Response(body,{headers:{'Content-Type':'text/event-stream'}})});
  const request=client.chat(config,credential).then(()=>({success:true}),error=>({error}));
  const result=await Promise.race([request,new Promise(resolve=>setImmediate(()=>resolve({waiting:true})))]);
  if(result.waiting)controller.close();await request;
  assert.equal(result.waiting,undefined,'terminal error must not wait for EOF');assert.equal(result.error?.code,'subscription_sharing_usage_limit_exceeded');assert.equal(result.error?.status,429);
});

test('SSE handles split UTF-8 frames and rejects missing or unterminated completion',async()=>{
  const bytes=new TextEncoder().encode(frame(completed));
  const client=createProviderClient({fetch:async()=>new Response(new ReadableStream({start(c){for(const byte of bytes)c.enqueue(Uint8Array.of(byte));c.close();}}))});
  assert.equal((await client.chat(config,credential)).text,'你好');
  for(const text of [frame({type:'response.output_text.delta',delta:'partial'}),frame(completed).trimEnd()]){
    const broken=createProviderClient({fetch:async()=>new Response(text)});
    await assert.rejects(broken.chat(config,credential),/provider_stream_incomplete/);
  }
});

test('aborting an already open SSE read returns cancelled rather than an upstream error',async()=>{
  const abort=new AbortController();let controller;
  const client=createProviderClient({fetch:async()=>new Response(new ReadableStream({start(c){controller=c;}}))});
  const request=client.chat(config,credential,{signal:abort.signal});
  await new Promise(resolve=>setImmediate(resolve));abort.abort();controller.error(new Error('transport stopped'));
  await assert.rejects(request,e=>e.code==='cancelled'&&e.status===499);
});

test('account model discovery uses the public route and each selected credential, preserving server order',async()=>{
  const client=createProviderClient({fetch:async(url,init)=>{assert.equal(url,'https://api.openai.com/v1/models');const id=init.headers.Authorization==='Bearer first'?'first-slug':'second-slug';return Response.json({models:[{slug:id,display_name:'Account model',visibility:'list'},{slug:'internal',display_name:'Hidden',visibility:'hidden'},{slug:'tail',display_name:'Last',visibility:'list'}]});}});
  for(const id of ['first','second'])assert.deepEqual((await client.listModels({...config,baseUrl:'https://other.example/v1'},{apiKey:id})).models,[{id:id+'-slug',name:'Account model'},{id:'tail',name:'Last'}]);
});

test('a namespaced function call retains its namespace when replayed with the local result',async()=>{
  let sent,turn=0;
  const call={type:'function_call',namespace:'mindstellar',call_id:'call-fixture',name:'task_create',arguments:'{"title":"Read"}'};
  const client=createProviderClient({fetch:async(url,init)=>{sent=JSON.parse(init.body);return sse([turn++===0?{type:'response.completed',response:{status:'completed',output:[call]}}:completed]);}});
  const first=await client.chat(config,credential,{messages:[{role:'user',content:'Create a task'}]});
  assert.deepEqual(first.toolCalls,[{id:'call-fixture',namespace:'mindstellar',name:'task_create',arguments:{title:'Read'}}]);
  await client.chat(config,credential,{messages:[{role:'assistant',toolCalls:first.toolCalls},{role:'tool',toolCallId:'call-fixture',content:'approved'}]});
  assert.deepEqual(sent.input,[{type:'function_call',namespace:'mindstellar',call_id:'call-fixture',name:'task_create',arguments:'{"title":"Read"}'},{type:'function_call_output',call_id:'call-fixture',output:'approved'}]);
});
