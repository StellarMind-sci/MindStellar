import test from 'node:test';
import assert from 'node:assert/strict';
import {createProviderClient} from '../modules/ai-provider-client.mjs';
import {createAdvisorTransport} from '../modules/ai-advisor-transport.mjs';
const config={providerId:'deepseek',protocol:'openai',baseUrl:'https://api.deepseek.com',model:'deepseek-flash',maxTokens:2048,authMode:'apiKey'};
test('DeepSeek directory keeps API id separate from official display name',async()=>{
 const client=createProviderClient({fetch:async()=>Response.json({data:[{id:'deepseek-flash',name:'DeepSeek-V4.1-Flash'}]})});
 assert.deepEqual((await client.listModels(config,{apiKey:'fixture-key'})).models,[{id:'deepseek-flash',name:'DeepSeek-V4.1-Flash'}]);
});
test('provider diagnostic retains HTTP status code parameter and request id without content',async()=>{
 const client=createProviderClient({fetch:async()=>Response.json({error:{code:'invalid_request_error',param:'max_tokens',message:'max_tokens invalid; private-text fixture-key'}},{status:422,headers:{'x-request-id':'req-123'}})});
 await assert.rejects(client.testConnection(config,{apiKey:'fixture-key'}),e=>{
  assert.deepEqual(e.diagnostic,{httpStatus:422,providerCode:'invalid_request_error',param:'max_tokens',requestId:'req-123'});
  assert.doesNotMatch(JSON.stringify(e),/fixture-key|private-text/);return true;
 });
});
test('transport preserves diagnostic through both error conversion layers',async()=>{
 const diagnostic={httpStatus:400,providerCode:'model_not_found',param:'model',requestId:'req-456'};
 const transport=createAdvisorTransport({backend:true,fetch:async()=>Response.json({ok:false,error:'provider_model_not_found',diagnostic},{status:502})});
 await assert.rejects(transport.testConnection(config),e=>{assert.deepEqual(e.diagnostic,diagnostic);assert.match(e.message,/400/);assert.match(e.message,/req-456/);return true;});
});
test('empty or truncated inference cannot mark connection successful',async()=>{
 const client=createProviderClient({fetch:async()=>Response.json({choices:[{finish_reason:'length',message:{content:'',reasoning_content:'private thoughts'}}]})});
 await assert.rejects(client.testConnection(config,{apiKey:'fixture-key'}),e=>e.code==='provider_output_incomplete');
});

test('DeepSeek model-name error extracts parameter and body request id without echoing text',async()=>{
 const client=createProviderClient({fetch:async()=>Response.json({error:{code:'invalid_request_error',param:null,message:'The supported API model names are deepseek-flash, deepseek-v4-pro, but you passed DeepSeek-v4.1-flash. (request_id: 6b0e6f9d-c494-4016-8f55-c35002b43ca8)'}},{status:400})});
 await assert.rejects(client.testConnection({...config,model:'DeepSeek-v4.1-flash'},{apiKey:'fixture-key'}),e=>{
  assert.equal(e.code,'provider_model_not_found');assert.equal(e.diagnostic.param,'model');assert.equal(e.diagnostic.httpStatus,400);
  assert.equal(e.diagnostic.requestId,'6b0e6f9d-c494-4016-8f55-c35002b43ca8');
  assert.doesNotMatch(JSON.stringify(e),/but you passed/);return true;
 });
});
test('diagnostics drop secret echoes even in structured fields',async()=>{
 const client=createProviderClient({fetch:async()=>Response.json({error:{code:'fixture-key',param:'messages.fixture-key',message:'fixture-key'}},{status:400,headers:{'x-request-id':'fixture-key'}})});
 await assert.rejects(client.testConnection(config,{apiKey:'fixture-key'}),e=>{assert.deepEqual(e.diagnostic,{httpStatus:400});return true;});
});
