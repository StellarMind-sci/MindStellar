const randomUUID=()=>globalThis.crypto.randomUUID();
import {providerDiagnostic} from './ai-provider-diagnostics.mjs';
import { getProvider } from './ai-provider-catalog.mjs';


export class AdvisorError extends Error { constructor(code,status=400){super(code);this.code=code;this.status=status;} }
function audioMime(value) {
  if(typeof value!=='string'||value.length>256||/[^\x20-\x7e]/.test(value))throw new AdvisorError('audio_invalid');
  const [type,...parameters]=value.split(';').map(part=>part.trim());
  if(!/^audio\/[a-z0-9][a-z0-9.+-]*$/i.test(type))throw new AdvisorError('audio_invalid');
  const seen=new Set(),parsed=[];
  for(const parameter of parameters){
    const match=parameter.match(/^([a-z]+)\s*=\s*(.+)$/i);if(!match)throw new AdvisorError('audio_invalid');
    const name=match[1].toLowerCase(),content=match[2];
    if(seen.has(name)||!['codecs','rate','channels'].includes(name))throw new AdvisorError('audio_invalid');
    if(name==='codecs'){
      const quoted=content.startsWith('"')&&content.endsWith('"');
      const valid=quoted?/^[a-z0-9][a-z0-9._+-]*(?:\s*,\s*[a-z0-9][a-z0-9._+-]*)*$/i.test(content.slice(1,-1)):/^[a-z0-9][a-z0-9._+-]*$/i.test(content);
      if(!valid)throw new AdvisorError('audio_invalid');
    }else if(!/^\d{1,6}$/.test(content)||Number(content)===0)throw new AdvisorError('audio_invalid');
    seen.add(name);parsed.push(name+'='+content.toLowerCase());
  }
  return [type.toLowerCase(),...parsed].join('; ');
}
function args(value) { if(typeof value==='string'){try{return JSON.parse(value);}catch{throw new AdvisorError('tool_arguments_invalid',502);}}return value??{}; }
function toolsOf(tools=[]) { return tools.map(t=>{const x=t.function??t;return {name:x.name,description:x.description??'',parameters:x.parameters??x.input_schema??{type:'object',properties:{}}};}); }
function callsOf(message) { return (message.toolCalls??message.tool_calls??[]).map(t=>({id:t.id??randomUUID(),name:t.name??t.function?.name,arguments:args(t.arguments??t.function?.arguments),...(t.namespace?{namespace:t.namespace}:{}),...(t.thoughtSignature?{thoughtSignature:t.thoughtSignature}:{})})); }
function requestUsage(raw,protocol,source) {
  if(!raw)return null;
  const inputTokens=protocol==='google'?raw.promptTokenCount:raw.prompt_tokens??raw.input_tokens;
  const outputTokens=protocol==='google'?raw.candidatesTokenCount:raw.completion_tokens??raw.output_tokens;
  return {kind:'request_usage',inputTokens:inputTokens??null,outputTokens:outputTokens??null,totalTokens:raw.total_tokens??raw.totalTokenCount??(Number.isFinite(inputTokens)&&Number.isFinite(outputTokens)?inputTokens+outputTokens:null),unit:'tokens',window:'request',source,observedAt:new Date().toISOString(),isEstimated:false};
}
const subscriptionStatuses={subscription_sharing_user_not_eligible:403,subscription_sharing_usage_limit_exceeded:429,subscription_sharing_usage_unavailable:503,subscription_sharing_unsupported_capability:400,subscription_sharing_route_not_supported:403,subscription_sharing_invalid_user:401,chatpass_v2_scope_not_authorized:403,chatpass_v2_invalid_authorization_context:403,subscription_sharing_user_unavailable:503};
function subscriptionError(value,status,requestId,credential,fallback='provider_stream_incomplete') {
  const safe=(text,pattern)=>typeof text==='string'&&pattern.test(text)&&!(credential?.apiKey&&text.includes(credential.apiKey));
  const code=safe(value?.code,/^[a-z][a-z0-9_]{0,127}$/)?value.code:fallback;
  const error=new AdvisorError(code,status??subscriptionStatuses[code]??502);
  if(safe(value?.param,/^[a-zA-Z0-9_$.[\]-]{1,128}$/))error.param=value.param;
  if(safe(requestId,/^[a-zA-Z0-9_-]{1,128}$/))error.requestId=requestId;
  return error;
}
async function subscriptionResponse(response,credential,signal) {
  if(!response.body)throw new AdvisorError('provider_stream_incomplete',502);
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',data=[],eventType='';
  const abort=()=>{void reader.cancel().catch(()=>{});};
  signal?.addEventListener('abort',abort,{once:true});
  try{
    while(true){
      if(signal?.aborted)throw new AdvisorError('cancelled',499);
      const {value,done}=await reader.read();
      if(signal?.aborted)throw new AdvisorError('cancelled',499);
      buffer+=decoder.decode(value,{stream:!done});
      let match;
      while((match=/\r\n|\n|\r(?!$)/.exec(buffer))){
        const line=buffer.slice(0,match.index);buffer=buffer.slice(match.index+match[0].length);
        if(line===''){
          const text=data.join('\n');data=[];const type=eventType;eventType='';
          if(!text||text==='[DONE]')continue;
          let event;try{event=JSON.parse(text);}catch{throw new AdvisorError('provider_response_invalid',502);}
          const eventName=event.type??type;
          if(['response.failed','response.incomplete','error'].includes(eventName))throw subscriptionError(event.response?.error??event.error??event,undefined,response.headers.get('x-request-id'),credential);
          if(eventName==='response.completed'){
            if(event.response?.status!=='completed'||!Array.isArray(event.response.output))throw new AdvisorError('provider_stream_incomplete',502);
            return event.response;
          }
        }else if(line.startsWith('data:'))data.push(line.slice(5).replace(/^ /,''));
        else if(line.startsWith('event:'))eventType=line.slice(6).trim();
      }
      if(buffer.length+data.reduce((size,line)=>size+line.length,0)>2*1024*1024)throw new AdvisorError('provider_response_invalid',502);
      if(done)throw new AdvisorError('provider_stream_incomplete',502);
    }
  }catch(e){if(signal?.aborted)throw new AdvisorError('cancelled',499);if(e instanceof AdvisorError)throw e;throw new AdvisorError('provider_stream_incomplete',502);}
  finally{signal?.removeEventListener('abort',abort);void reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function createProviderClient({ fetch: fetcher = globalThis.fetch } = {}) {
  async function json(url,{credential,protocol,signal,body,method='GET'}={}) {
    const headers={'Content-Type':'application/json'};
    if(protocol==='anthropic'){headers['anthropic-version']='2023-06-01';if(credential?.apiKey)headers['x-api-key']=credential.apiKey;}
    else if(protocol==='google'){if(credential?.apiKey)headers['x-goog-api-key']=credential.apiKey;}
    else if(credential?.apiKey)headers.Authorization=`Bearer ${credential.apiKey}`;
    let response;
    try{response=await fetcher(url,{method,headers,body:body?JSON.stringify(body):undefined,signal,redirect:'error'});}catch(e){if(signal?.aborted)throw new AdvisorError('cancelled',499);throw new AdvisorError('provider_unreachable',502);}
    if(!response.ok){
      let remote;try{remote=await response.json();}catch{}
      const diagnostic=providerDiagnostic(response,remote,credential,body);
      const modelMissing=diagnostic.param==='model'&&/supported API model names|model (?:not (?:found|exist)|does not exist)|unknown model/i.test(remote?.error?.message??'');
      const quota=response.status===402||['insufficient_quota','insufficient_balance','balance_insufficient','credit_balance_too_low'].includes(remote?.error?.code);
      const code=modelMissing?'provider_model_not_found':quota?'provider_quota_exhausted':response.status===401?'provider_credentials_rejected':response.status===403?'provider_permission_denied':
       response.status===404&&method==='POST'?'provider_model_not_found':[404,405,501].includes(response.status)?'provider_unsupported':
       response.status===429?'provider_rate_limited':[400,422].includes(response.status)?'provider_request_invalid':
       [408,504].includes(response.status)?'request_timeout':'provider_failed';
      const error=new AdvisorError(code,code==='provider_model_not_found'?404:code==='provider_unsupported'?501:502);error.diagnostic=diagnostic;throw error;
    }
    try{return await response.json();}catch{throw new AdvisorError('provider_response_invalid',502);}
  }
  async function listModels(config,credential,signal) {
    const models=[];let cursor='';const seen=new Set();
    try{
      for(let page=0;page<20;page++){
        let url=config.authMode==='chatgpt'?'https://api.openai.com/v1/models':`${config.baseUrl}/models`;
        if(cursor)url+='?'+new URLSearchParams(config.protocol==='google'?{pageToken:cursor}:{after_id:cursor});
        const data=await json(url,{credential,protocol:config.protocol,signal});
        const rows=config.protocol==='google'||config.authMode==='chatgpt'?data.models:data.data;
        if(!Array.isArray(rows))throw new AdvisorError('provider_response_invalid',502);
        for(const row of rows){if(config.authMode==='chatgpt'&&row.visibility!=='list')continue;if(config.protocol==='google'&&row.supportedGenerationMethods&&!row.supportedGenerationMethods.includes('generateContent'))continue;const id=config.authMode==='chatgpt'?row.slug:config.protocol==='google'?row.name?.replace(/^models\//,''):row.id;if(typeof id==='string')models.push({id,name:row.display_name??row.displayName??row.name??id});}
        cursor=config.protocol==='google'?data.nextPageToken:(data.has_more?data.last_id:null);
        if(!cursor)break;if(seen.has(cursor)||page===19)throw new AdvisorError('model_pagination_incomplete',502);seen.add(cursor);
      }
      return {status:'available',models,source:'live',observedAt:new Date().toISOString(),manualAllowed:true};
    }catch(e){if(e.code==='provider_unsupported')return {status:'unsupported',models:[],source:config.baseUrl+'/models',observedAt:new Date().toISOString(),manualAllowed:true};throw e;}
  }
  function contentParts(content,protocol){
   if(!Array.isArray(content))return content?[protocol==='google'?{text:String(content)}:{type:'text',text:String(content)}]:[];
   return content.map(part=>{if(part.type==='text')return protocol==='google'?{text:String(part.text||'')}:{type:'text',text:String(part.text||'')};
    const url=part.type==='image_url'&&part.image_url?.url,match=typeof url==='string'&&url.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);if(!match||url.length>750000)throw new AdvisorError('chat_input_invalid');
    return protocol==='google'?{inlineData:{mimeType:match[1],data:match[2]}}:{type:'image',source:{type:'base64',media_type:match[1],data:match[2]}};
   });
  }
  async function chat(config,credential,{messages=[],tools=[],signal}={}) {
    if(!config.model)throw new AdvisorError('model_required');
    if(!Array.isArray(messages)||!Array.isArray(tools))throw new AdvisorError('chat_input_invalid');
    const definitions=toolsOf(tools);const system=messages.filter(m=>m.role==='system').map(m=>String(m.content??'')).join('\n');
    let url,body;
    if(config.authMode==='chatgpt'){
      url='https://api.openai.com/v1/responses';
      const input=messages.filter(m=>m.role!=='system').flatMap(m=>m.role==='tool'?[{type:'function_call_output',call_id:m.tool_call_id??m.toolCallId,output:typeof m.content==='string'?m.content:JSON.stringify(m.content)}]:[...(m.content?[{role:m.role,content:Array.isArray(m.content)?m.content.map(p=>p.type==='text'?{type:'input_text',text:p.text}:{type:'input_image',image_url:p.image_url?.url}):String(m.content)}]:[]),...callsOf(m).map(c=>({type:'function_call',call_id:c.id,name:c.name,arguments:JSON.stringify(c.arguments),...(c.namespace?{namespace:c.namespace}:{})}))]);
      body={model:config.model,input,instructions:system,store:false,stream:true,...(definitions.length?{tools:[{type:'namespace',name:'mindstellar',description:'MindStellar local tools',tools:definitions.map(t=>({type:'function',...t}))}]}:{})};
      let response;try{response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${credential?.apiKey??''}`},body:JSON.stringify(body),signal,redirect:'error'});}catch{throw new AdvisorError(signal?.aborted?'cancelled':'provider_unreachable',signal?.aborted?499:502);}
      if(!response.ok){
        let value;try{value=await response.json();}catch{}
        const fallback=response.status===401?'provider_credentials_rejected':response.status===403?'provider_permission_denied':response.status===404?'provider_model_not_found':response.status===429?'provider_rate_limited':'provider_failed';
        const error=subscriptionError(value?.error,response.status,response.headers.get('x-request-id'),credential,fallback);
        error.bodyShape=value?.error?'error':value&&Object.hasOwn(value,'detail')?'detail':'other';throw error;
      }
      const completed=await subscriptionResponse(response,credential,signal);
      return {text:completed.output.filter(o=>o.type==='message').flatMap(o=>o.content??[]).filter(c=>c.type==='output_text').map(c=>c.text).join(''),toolCalls:completed.output.filter(o=>o.type==='function_call').map(o=>({id:o.call_id,name:o.name,arguments:args(o.arguments),...(o.namespace?{namespace:o.namespace}:{})})),usage:requestUsage(completed.usage,'openai',url)};
    }
    if(config.protocol==='anthropic'){
      const converted=messages.filter(m=>m.role!=='system').map(m=>{
        if(m.role==='tool')return {role:'user',content:[{type:'tool_result',tool_use_id:m.tool_call_id??m.toolCallId,content:typeof m.content==='string'?m.content:JSON.stringify(m.content)}]};
        const content=contentParts(m.content,'anthropic');
        for(const call of callsOf(m))content.push({type:'tool_use',id:call.id,name:call.name,input:call.arguments});
        return {role:m.role==='assistant'?'assistant':'user',content:content.length?content:[{type:'text',text:' '}]};
      });
      // Consecutive tool results belong in one user turn.
      const merged=[];for(const m of converted){if(merged.at(-1)?.role===m.role)merged.at(-1).content.push(...m.content);else merged.push(m);}
      let outputLimit=config.maxTokens;
      if(outputLimit==null){
        let modelInfo;try{modelInfo=await json(config.baseUrl+'/models/'+encodeURIComponent(config.model),{credential,protocol:config.protocol,signal});}catch(error){if(error.code==='provider_unsupported')throw new AdvisorError('model_output_limit_required');throw error;}
        outputLimit=modelInfo.max_tokens;if(!Number.isSafeInteger(outputLimit)||outputLimit<1)throw new AdvisorError('model_output_limit_required');
      }
      url=config.baseUrl+'/messages';body={model:config.model,max_tokens:outputLimit,messages:merged,...(system?{system}:{}),...(definitions.length?{tools:definitions.map(t=>({name:t.name,description:t.description,input_schema:t.parameters}))}:{})};
    }else if(config.protocol==='google'){
      const callNames=new Map();for(const m of messages)for(const c of callsOf(m))callNames.set(c.id,c.name);
      const contents=messages.filter(m=>m.role!=='system').map(m=>{
        if(m.role==='tool')return {role:'user',parts:[{functionResponse:{id:m.tool_call_id??m.toolCallId,name:m.name??callNames.get(m.tool_call_id??m.toolCallId),response:typeof m.content==='object'?m.content:{result:m.content}}}]};
        const parts=contentParts(m.content,'google');
        for(const c of callsOf(m))parts.push({functionCall:{id:c.id,name:c.name,args:c.arguments},...(c.thoughtSignature?{thoughtSignature:c.thoughtSignature}:{})});
        return {role:m.role==='assistant'?'model':'user',parts:parts.length?parts:[{text:' '}]};
      });
      url=`${config.baseUrl}/models/${encodeURIComponent(config.model.replace(/^models\//,''))}:generateContent`;
      body={contents,...(config.maxTokens!=null?{generationConfig:{maxOutputTokens:config.maxTokens}}:{}),...(system?{systemInstruction:{parts:[{text:system}]}}:{}),...(definitions.length?{tools:[{functionDeclarations:definitions}]}:{})};
    }else{
      url=config.baseUrl+'/chat/completions';body={model:config.model,stream:false,...(config.maxTokens!=null?{[config.providerId==='openai'?'max_completion_tokens':'max_tokens']:config.maxTokens}:{}),messages:messages.map(m=>{
        if(m.role==='tool')return {role:'tool',tool_call_id:m.tool_call_id??m.toolCallId,content:typeof m.content==='string'?m.content:JSON.stringify(m.content)};
        const calls=callsOf(m);return {role:m.role,content:m.content??null,...(calls.length?{tool_calls:calls.map(c=>({id:c.id,type:'function',function:{name:c.name,arguments:JSON.stringify(c.arguments)}}))}:{})};
      }),...(definitions.length?{tools:definitions.map(t=>({type:'function',function:t}))}:{})};
    }
    const data=await json(url,{credential,protocol:config.protocol,signal,body,method:'POST'});
    if(config.protocol==='anthropic'){
      if(!Array.isArray(data.content))throw new AdvisorError('provider_response_invalid',502);
      return {text:data.content.filter(x=>x.type==='text').map(x=>x.text).join(''),toolCalls:data.content.filter(x=>x.type==='tool_use').map(x=>({id:x.id,name:x.name,arguments:args(x.input)})),usage:requestUsage(data.usage,'anthropic',url)};
    }
    if(config.protocol==='google'){
      const parts=data.candidates?.[0]?.content?.parts;if(!Array.isArray(parts))throw new AdvisorError('provider_response_invalid',502);
      return {text:parts.filter(x=>x.text&&!x.thought).map(x=>x.text).join(''),toolCalls:parts.filter(x=>x.functionCall).map(x=>({id:x.functionCall.id??randomUUID(),name:x.functionCall.name,arguments:args(x.functionCall.args),...(x.thoughtSignature?{thoughtSignature:x.thoughtSignature}:{})})),usage:requestUsage(data.usageMetadata,'google',url)};
    }
    const message=data.choices?.[0]?.message;if(!message)throw new AdvisorError('provider_response_invalid',502);
    if(['length','content_filter','insufficient_system_resource','aborted'].includes(data.choices[0].finish_reason))throw new AdvisorError('provider_output_incomplete',502);
    if(!String(message.content??'').trim()&&!callsOf(message).length)throw new AdvisorError('provider_output_empty',502);
    return {text:message.content??'',toolCalls:callsOf(message),usage:requestUsage(data.usage,'openai',url)};
  }
  async function usage(config,credential,signal) {
    const provider=getProvider(config.providerId);const observedAt=new Date().toISOString();
    if(config.authMode==='chatgpt')return {status:'unsupported',entries:[],source:'https://chatgpt.com/settings/usage',unit:'not_available',window:'not_available',observedAt,isEstimated:false,reason:'ChatGPT 套餐暂无授权数值接口，请打开管理用量。'};
    const base={status:'unsupported',entries:[],source:provider.usageUrl??provider.consoleUrl??'user-configured endpoint',unit:'not_available',window:'not_available',observedAt,isEstimated:false,reason:'No authorized account usage endpoint; API usage is not subscription quota.'};
    if(config.providerId==='deepseek'){
      const url=config.baseUrl+'/user/balance';const data=await json(url,{credential,signal});
      if(!Array.isArray(data.balance_infos))throw new AdvisorError('provider_response_invalid',502);
      return {...base,status:'available',source:url,unit:'per_currency',window:'current_balance',reason:null,entries:data.balance_infos.map(x=>({kind:'balance',value:Number(x.total_balance),unit:x.currency,window:'current_balance',source:url,isEstimated:false}))};
    }
    if(config.providerId==='openrouter'){
      const url=config.baseUrl+'/key';const {data}=await json(url,{credential,signal});if(!data)throw new AdvisorError('provider_response_invalid',502);
      const entries=[];for(const [field,kind] of [['usage','key_usage'],['limit','key_limit'],['limit_remaining','key_limit_remaining']])if(typeof data[field]==='number')entries.push({kind,value:data[field],unit:'USD',source:url,window:field==='usage'?'key_lifetime':data.limit_reset??'key_lifetime',isEstimated:false});
      return {...base,status:'available',entries,source:url,unit:'USD',window:data.limit_reset??'key_lifetime',reason:null};
    }
    return base;
  }
  async function transcribe(config,credential,{audioBase64,mimeType='audio/webm',signal}={}) {
    if(!config.stt?.endpoint)throw new AdvisorError('stt_endpoint_required');
    const type=audioMime(mimeType);
    if(typeof audioBase64!=='string'||!audioBase64.length||audioBase64.length>900000||! /^[A-Za-z0-9+/]*={0,2}$/.test(audioBase64)||audioBase64.length%4!==0)throw new AdvisorError('audio_invalid');
    const data=new FormData();data.append('file',new Blob([Uint8Array.from(globalThis.atob(audioBase64),character=>character.charCodeAt(0))],{type}),'audio');if(config.stt.model)data.append('model',config.stt.model);
    let response;try{response=await fetcher(config.stt.endpoint,{method:'POST',headers:credential?.sttApiKey?{Authorization:`Bearer ${credential.sttApiKey}`}:{},body:data,signal,redirect:'error'});}catch{throw new AdvisorError('stt_failed',502);}
    if(!response.ok)throw new AdvisorError('stt_failed',502);
    let result;try{result=await response.json();}catch{throw new AdvisorError('stt_response_invalid',502);}if(typeof result.text!=='string')throw new AdvisorError('stt_response_invalid',502);return {text:result.text};
  }
  return Object.freeze({listModels,chat,usage,transcribe,testConnection:async(config,credential,signal)=>{const response=await chat(config,credential,{messages:[{role:'user',content:'Reply OK.'}],signal});return {ok:true,model:config.model,usage:response.usage};}});
}

