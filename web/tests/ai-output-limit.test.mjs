import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProviderConfig} from '../modules/ai-provider-catalog.mjs';
import {createProviderClient} from '../modules/ai-provider-client.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';
import {modelConnectionConfig} from '../modules/ai-advisor-settings.mjs';

test('new connections default to no app output cap and preserve explicit large limits',()=>{
 assert.equal(createAdvisorDefaults().config.maxTokens,null);
 for(const maxTokens of [undefined,null,'','  ']){
  assert.equal(normalizeProviderConfig({providerId:'deepseek',maxTokens}).maxTokens,null);
  assert.equal(modelConnectionConfig({provider:'deepseek',maxTokens}).maxTokens,null);
 }
 for(const maxTokens of [2048,32768,131072])assert.equal(modelConnectionConfig({provider:'deepseek',maxTokens}).maxTokens,maxTokens);
 for(const maxTokens of [0,-1,1.5,'bad',true,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>normalizeProviderConfig({providerId:'deepseek',maxTokens}),/max_tokens_invalid/);
});
for(const providerId of ['openai','deepseek','google'])test(providerId+' omits unset output limits and sends explicit limits unchanged',async()=>{
 const requests=[];const client=createProviderClient({fetch:async(url,init)=>{requests.push(JSON.parse(init.body));return Response.json(providerId==='google'?{candidates:[{content:{parts:[{text:'ok'}]}}]}:{choices:[{message:{content:'ok'},finish_reason:'stop'}]});}});
 for(const limit of [null,32768]){
  const config=normalizeProviderConfig({providerId,model:'fixture',maxTokens:limit});await client.chat(config,{}, {messages:[{role:'user',content:'hello'}]});
  const body=requests.at(-1),fields=providerId==='google'?(body.generationConfig||{}):body,key=providerId==='google'?'maxOutputTokens':providerId==='openai'?'max_completion_tokens':'max_tokens';
  if(limit===null)assert.equal(Object.hasOwn(fields,key),false);else assert.equal(fields[key],32768);
 }
});
test('Anthropic automatic output limit uses live model maximum instead of a guessed cap',async()=>{
 const requests=[];const client=createProviderClient({fetch:async(url,init)=>{requests.push({url,init});return Response.json(init.method==='GET'?{id:'fixture',max_tokens:65536}:{content:[{type:'text',text:'ok'}]});}});
 const config=normalizeProviderConfig({providerId:'anthropic',model:'fixture'});await client.chat(config,{apiKey:'fixture-key'},{messages:[{role:'user',content:'hello'}]});
 assert.equal(requests.length,2);assert.equal(requests[0].url,'https://api.anthropic.com/v1/models/fixture');assert.equal(JSON.parse(requests[1].init.body).max_tokens,65536);
 requests.length=0;await client.chat({...config,maxTokens:32000},{},{messages:[]});assert.equal(requests.length,1);assert.equal(JSON.parse(requests[0].init.body).max_tokens,32000);
});
test('Anthropic missing model maximum asks for an explicit limit without guessing or sending chat',async()=>{
 const requests=[];const client=createProviderClient({fetch:async(url,init)=>{requests.push(init.method);return Response.json({id:'fixture'});}});
 await assert.rejects(client.chat(normalizeProviderConfig({providerId:'anthropic',model:'fixture'}),{},{messages:[]}),e=>e.code==='model_output_limit_required');assert.deepEqual(requests,['GET']);
});
