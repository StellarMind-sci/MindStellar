import {knowledgeOwner} from './knowledge-account.mjs';
/** File operations use their own lightweight local session, independent of AI providers. */
const sessions=new WeakMap();
function failure(reason,message){return Object.assign(Error(message),{code:'knowledge_native',reason});}
const wrongResponse=()=>failure('unexpected_response','本机文件接口返回了网页或无效数据。请通过知星启动器打开本机知星，再重试。');
const expired=()=>failure('session_required','本机文件会话不可用。请在独立标签页打开本机知星，再重试。');
const unavailable=()=>failure('unavailable','无法连接本机文件服务，请打开本机知星后重试。');
async function readJson(response){
 if(!/^application\/json\b/i.test(response.headers.get('Content-Type')||''))throw wrongResponse();
 try{return await response.json();}catch{throw wrongResponse();}
}
export async function knowledgeNativeSession(fetcher=globalThis.fetch,{refresh=false}={}){
 if(knowledgeOwner)throw failure('unsupported','当前账号使用独立的知识库，可在这里导入本机文件。');
 if(refresh)sessions.delete(fetcher);
 if(!sessions.has(fetcher)){
  const pending=(async()=>{
   let response;
   try{response=await fetcher('/api/knowledge/session',{credentials:'same-origin',signal:AbortSignal.timeout(8000)});}catch{throw unavailable();}
   if([401,403].includes(response.status))throw expired();
   const value=await readJson(response);
   if(!response.ok)throw unavailable();
   if(!value?.capabilities?.knowledgeFilesystem)throw failure('unsupported','当前入口不提供本机文件服务，请在本机知星中打开知识库。');
   if(typeof value.csrfToken!=='string'||!value.csrfToken)throw wrongResponse();
   return value;
  })().catch(error=>{if(sessions.get(fetcher)===pending)sessions.delete(fetcher);throw error;});
  sessions.set(fetcher,pending);
 }
 return sessions.get(fetcher);
}
async function request(action,{payload,body,headers={}}={},fetcher=globalThis.fetch){
 for(let attempt=0;attempt<2;attempt++){
  const session=await knowledgeNativeSession(fetcher,{refresh:!!attempt});let response;
  try{response=await fetcher('/api/knowledge/'+action,{method:'POST',credentials:'same-origin',headers:{'X-MindStellar-CSRF':session.csrfToken,...headers},body:body??JSON.stringify(payload??{})});}catch{sessions.delete(fetcher);throw unavailable();}
  if([401,403].includes(response.status)){sessions.delete(fetcher);if(!attempt)continue;throw expired();}
  if(!response.ok){
   if(response.status===413)throw failure('too_large','文件过大，请使用系统文件选择器导入。');
   const result=await readJson(response);
   throw failure('operation_failed',result?.message||'文件操作未完成，请重试。');
  }
  return response;
 }
}
export async function knowledgeNativeRequest(action,payload={},fetcher=globalThis.fetch){const response=await request(action,{payload,headers:{'Content-Type':'application/json'}},fetcher);const result=await readJson(response);if(!result?.ok)throw failure('operation_failed',result?.message||'文件操作未完成，请重试。');return result.data;}
export async function knowledgeNativeFile(locator,expectedRoot,fetcher=globalThis.fetch){
 const response=await request('file/binary',{payload:{locator,...(expectedRoot?{expectedRoot}:{})},headers:{'Content-Type':'application/json'}},fetcher);
 if(!response.headers.has('X-MindStellar-Filename'))throw wrongResponse();
 const name=decodeURIComponent(response.headers.get('X-MindStellar-Filename')||'文件'),modified=Number(response.headers.get('X-MindStellar-Modified')||0),blob=await response.blob();
 return {file:new File([blob],name,{type:knowledgeMime(name),lastModified:modified}),fingerprint:response.headers.get('X-MindStellar-Fingerprint')};
}
export async function knowledgeNativeUpload(file,{mountId='root',relativePath='',expectedRoot}={},fetcher=globalThis.fetch){const response=await request('file/upload',{body:file,headers:{'Content-Type':'application/octet-stream','X-MindStellar-Filename':encodeURIComponent(file.name),'X-MindStellar-File-Size':String(file.size),'X-MindStellar-Mount':encodeURIComponent(mountId),'X-MindStellar-Relative-Path':encodeURIComponent(relativePath),...(expectedRoot?{'X-MindStellar-Root':encodeURIComponent(expectedRoot)}:{})}},fetcher);const result=await readJson(response);if(!result?.ok)throw failure('operation_failed',result?.message||'文件导入未完成，请重试。');return result.data;}
export function knowledgeMime(name){return ({pdf:'application/pdf',epub:'application/epub+zip',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',svg:'image/svg+xml',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4'})[String(name).split('.').pop().toLowerCase()]||'application/octet-stream';}
