// Only bounded metadata crosses the provider boundary. Never include raw messages or request bodies.
export function safeDiagnostic(input={},secrets=[]){
 const result={};if(!input||typeof input!=='object')return result;
 const safe=(value,pattern)=>typeof value==='string'&&pattern.test(value)&&!secrets.some(s=>typeof s==='string'&&s.length&&value.includes(s));
 if(Number.isInteger(input.httpStatus)&&input.httpStatus>=100&&input.httpStatus<=599)result.httpStatus=input.httpStatus;
 if(safe(input.providerCode,/^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,95}$/))result.providerCode=input.providerCode;
 if(safe(input.param,/^(?:model|max_tokens|max_completion_tokens|thinking|reasoning_effort|messages|tools|tool_choice|stream|stream_options|temperature|top_p|response_format|generationConfig)(?:[.[\]A-Za-z0-9_-]{0,90})$/))result.param=input.param;
 if(safe(input.requestId,/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/))result.requestId=input.requestId;
 return result;
}
export function providerDiagnostic(response,remote,credential={},body){
 const error=remote?.error??{},message=typeof error.message==='string'?error.message:'';
 const secrets=[...Object.values(credential),...(body?.messages??[]).map(m=>m.content).filter(x=>typeof x==='string')];
 let param=error.param;
 if(!param){
  if(/supported API model names|model (?:not (?:found|exist)|does not exist)|unknown model/i.test(message))param='model';
  else param=['max_tokens','max_completion_tokens','reasoning_effort','thinking','tool_choice','tools','messages','stream_options'].find(name=>new RegExp('\\b'+name+'\\b','i').test(message));
 }
 const requestId=response.headers.get('x-request-id')??response.headers.get('request-id')??response.headers.get('x-ds-request-id')??remote?.request_id??message.match(/\brequest_id:\s*([a-f0-9-]{36})\b/i)?.[1];
 return safeDiagnostic({httpStatus:response.status,providerCode:typeof error.code==='number'?String(error.code):error.code??error.type,param,requestId},secrets);
}
export function diagnosticText(input){
 const d=safeDiagnostic(input),parts=[];
 if(d.httpStatus)parts.push('HTTP '+d.httpStatus);
 if(d.providerCode)parts.push('厂商错误码 '+d.providerCode);
 if(d.param)parts.push('参数 '+d.param);
 if(d.requestId)parts.push('请求编号 '+d.requestId);
 const recovery=d.param==='model'?'请读取可用模型，选择 API ID（不是显示名称），保存后重新测试。':
 /^(max_tokens|max_completion_tokens|generationConfig)/.test(d.param??'')?'请按所选模型的范围调整最大输出 token，保存后重新测试。':
 /^(thinking|reasoning_effort)/.test(d.param??'')?'请检查该模型支持的思考模式与强度。':
 /^(tools|tool_choice|messages)/.test(d.param??'')?'请新建对话重试；若短连接测试成功而工具对话失败，请携带此请求编号排查工具参数。':'';
 return [recovery,parts.join(' · ')].filter(Boolean).join('\n');
}
