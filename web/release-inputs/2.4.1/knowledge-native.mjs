/** File operations use their own lightweight local session, independent of AI providers. */
const sessions=new WeakMap();
function failure(message){const error=Error(message);error.code='knowledge_native';return error;}
export async function knowledgeNativeSession(fetcher=globalThis.fetch,{refresh=false}={}){
 if(refresh)sessions.delete(fetcher);
 if(!sessions.has(fetcher))sessions.set(fetcher,(async()=>{const response=await fetcher('/api/knowledge/session',{credentials:'same-origin',signal:AbortSignal.timeout(8000)});if(!response.ok)throw failure(response.status===401?'本机会话已过期，请重新载入主页面。':'本机文件服务尚未连接，请重新启动知星后重试。');const value=await response.json();if(!value.capabilities?.knowledgeFilesystem)throw failure('当前入口不支持本机文件管理。');return value;})().catch(error=>{sessions.delete(fetcher);throw error;}));
 return sessions.get(fetcher);
}
async function request(action,{payload,body,headers={}}={},fetcher=globalThis.fetch){
 for(let attempt=0;attempt<2;attempt++){
  const session=await knowledgeNativeSession(fetcher,{refresh:!!attempt});let response;
  try{response=await fetcher('/api/knowledge/'+action,{method:'POST',credentials:'same-origin',headers:{'X-MindStellar-CSRF':session.csrfToken,...headers},body:body??JSON.stringify(payload??{})});}catch{throw failure('无法连接本机文件服务，请确认知星服务正在运行后重试。');}
  if(response.status===403&&!attempt)continue;
  if(!response.ok){let result;try{result=await response.json();}catch{}throw failure(result?.message||(response.status===401?'会话已过期，请重新载入主页面。':response.status===413?'文件过大，请使用系统文件选择器导入。':'文件操作未完成，请重试。'));}
  return response;
 }
}
export async function knowledgeNativeRequest(action,payload={},fetcher=globalThis.fetch){const response=await request(action,{payload,headers:{'Content-Type':'application/json'}},fetcher);const result=await response.json();if(!result.ok)throw failure(result.message||'文件操作未完成，请重试。');return result.data;}
export async function knowledgeNativeFile(locator,expectedRoot,fetcher=globalThis.fetch){
 const response=await request('file/binary',{payload:{locator,...(expectedRoot?{expectedRoot}:{})},headers:{'Content-Type':'application/json'}},fetcher);
 const name=decodeURIComponent(response.headers.get('X-MindStellar-Filename')||'文件'),modified=Number(response.headers.get('X-MindStellar-Modified')||0),blob=await response.blob();
 return {file:new File([blob],name,{type:knowledgeMime(name),lastModified:modified}),fingerprint:response.headers.get('X-MindStellar-Fingerprint')};
}
export async function knowledgeNativeUpload(file,{relativePath='',expectedRoot}={},fetcher=globalThis.fetch){const response=await request('file/upload',{body:file,headers:{'Content-Type':'application/octet-stream','X-MindStellar-Filename':encodeURIComponent(file.name),'X-MindStellar-File-Size':String(file.size),'X-MindStellar-Relative-Path':encodeURIComponent(relativePath),...(expectedRoot?{'X-MindStellar-Root':encodeURIComponent(expectedRoot)}:{})}},fetcher);return (await response.json()).data;}
export function knowledgeMime(name){return ({pdf:'application/pdf',epub:'application/epub+zip',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',svg:'image/svg+xml',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4'})[String(name).split('.').pop().toLowerCase()]||'application/octet-stream';}
