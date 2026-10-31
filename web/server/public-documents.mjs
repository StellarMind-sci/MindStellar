import {secureProviderFetch} from './network.mjs';
import {advisorError} from '../modules/ai-advisor-errors.mjs';
const MAX_BYTES=20*1024*1024;
function publicUrl(value){
 let url;try{url=new URL(value);}catch{throw advisorError('knowledge_download_url');}
 const host=url.hostname.toLowerCase().replace(/\.$/,'');
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href.length>2048||url.port||!host.includes('.')||host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host.endsWith('.internal')||/^\d+(?:\.\d+)*$/.test(host)||host.includes(':'))throw advisorError('knowledge_download_url');
 url.hash='';return url;
}
function decodeEntities(text){return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,key)=>{if(key[0]==='#'){const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}[key.toLowerCase()]||'';});}
function filename(value,fallback){return String(value||fallback).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim().slice(0,180)||fallback;}
async function bytesOf(response,maxBytes){
 if(Number(response.headers.get('content-length'))>maxBytes)throw advisorError('knowledge_download_large');if(!response.body)throw advisorError('knowledge_download_failed');const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw advisorError('knowledge_download_large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 return Buffer.concat(chunks);
}
export function createPublicDocumentDownload({fetch:fetcher=secureProviderFetch,maxBytes=MAX_BYTES,timeoutMs=30000}={}){
 return async({url:input,signal}={})=>{
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');let url=publicUrl(input);const deadline=AbortSignal.timeout(timeoutMs),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  try{
   let response;for(let redirect=0;redirect<=3;redirect++){
    response=await fetcher(url.href,{signal:combined,publicOnly:true,maxResponseBytes:Math.min(MAX_BYTES,maxBytes),redirect:'manual',headers:{Accept:'application/pdf,text/html,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,*/*;q=0.5','User-Agent':'MindStellar/1.0 (document reader)'}});
    if(response.status>=300&&response.status<400){const location=response.headers.get('location');await response.body?.cancel();if(!location||redirect===3)throw advisorError('knowledge_download_failed');url=publicUrl(new URL(location,url).href);continue;}break;
   }
   if(!response?.ok){await response?.body?.cancel();throw advisorError('knowledge_download_failed');}
   let bytes=await bytesOf(response,Math.min(MAX_BYTES,maxBytes));if(!bytes.length)throw advisorError('knowledge_download_failed');
   let name;try{name=decodeURIComponent(url.pathname.split('/').pop());}catch{name='在线文档';}name=filename(name,'在线文档');let mimeType=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()||'',ext=name.split('.').pop().toLowerCase();
   if(mimeType==='text/html'||/^\s*<(?:!doctype html|html)/i.test(bytes.subarray(0,500).toString())){
    const html=bytes.toString('utf8'),title=decodeEntities(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]*>/g,'').trim()||name);
    const text=decodeEntities(html.replace(/<(script|style|form|nav|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<\/(?:p|div|h[1-6]|li|section|article|tr)>|<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')).replace(/[\t ]+/g,' ').replace(/\n\s*\n+/g,'\n\n').trim();if(!text)throw advisorError('knowledge_download_failed');bytes=Buffer.from('# '+title+'\n\n来源：'+url.href+'\n\n'+text);name=filename(title,'网页正文')+'.md';mimeType='text/markdown';
   }else if(mimeType==='application/pdf'||ext==='pdf'){if(!bytes.subarray(0,1024).toString('latin1').includes('%PDF-'))throw advisorError('knowledge_download_format');if(ext!=='pdf')name+='.pdf';mimeType='application/pdf';}
   else if(['docx','xlsx','pptx','epub'].includes(ext)){if(bytes[0]!==0x50||bytes[1]!==0x4b)throw advisorError('knowledge_download_format');}
   else if(['doc','xls','ppt'].includes(ext)){if(bytes.subarray(0,4).toString('hex')!=='d0cf11e0')throw advisorError('knowledge_download_format');}
   else if(['txt','md','csv','json','xml','tex','py','java','cpp','c','h','hpp','js','ts','rs','go'].includes(ext)||mimeType==='text/plain'){if(bytes.includes(0))throw advisorError('knowledge_download_format');if(!['txt','md','csv','json','xml','tex','py','java','cpp','c','h','hpp','js','ts','rs','go'].includes(ext))name+='.txt';mimeType='text/plain';}
   else throw advisorError('knowledge_download_format');
   if(signal?.aborted)throw new DOMException('Cancelled','AbortError');return {name,mimeType,size:bytes.length,base64:bytes.toString('base64'),sourceUrl:url.href};
  }catch(error){if(signal?.aborted)throw new DOMException('Cancelled','AbortError');if(deadline.aborted)throw advisorError('request_timeout');if(error?.code?.startsWith('knowledge_download_'))throw error;throw advisorError('knowledge_download_failed');}
 };
}
