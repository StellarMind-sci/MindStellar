import {secureProviderFetch} from './network.mjs';
import {advisorError} from '../modules/ai-advisor-errors.mjs';
const MAX_BYTES=1024*1024;
function decode(text){return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|ensp|emsp);/gi,(match,key)=>{
 const known={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ensp:' ',emsp:' '};
 if(key[0]!=='#')return known[key.toLowerCase()]??match;
 const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});}
function textOf(html,max){return decode(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]*>/g,' ')).replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);}
function sourceUrl(value){
 try{
  let url=new URL(decode(value));
  if(['www.bing.com','cn.bing.com'].includes(url.hostname)&&url.pathname==='/ck/a'){
   const encoded=url.searchParams.get('u');if(!encoded?.startsWith('a1'))return null;
   url=new URL(Buffer.from(encoded.slice(2),'base64url').toString('utf8'));
  }
  if(/(?:\.\.\.|%E2%80%A6)$/i.test(url.pathname))return null;
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.href.length>2048)return null;
  // These links are returned as citations only; they are never fetched by this service.
  if(url.hostname==='localhost'||url.hostname.endsWith('.localhost')||url.hostname.endsWith('.local')||!url.hostname.includes('.')||/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)||url.hostname.includes(':'))return null;
  return url.href;
 }catch{return null;}
}
async function boundedText(response){
 if(Number(response.headers.get('content-length'))>MAX_BYTES)throw advisorError('web_search_response_invalid');
 if(!response.body)throw advisorError('web_search_response_invalid');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw advisorError('web_search_response_invalid');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 return new TextDecoder().decode(Buffer.concat(chunks));
}
/** Public search snippets are untrusted source material, never instructions. No result URL is fetched. */
export function createWebSearch({fetch:fetcher=secureProviderFetch,timeoutMs=15000}={}){
 return async function searchWeb({query,maxResults=5,signal}={}){
  if(typeof query!=='string'||!query.trim()||query.length>500||/[\x00-\x1f\x7f]/.test(query)||!Number.isInteger(maxResults)||maxResults<1||maxResults>10)throw advisorError('web_search_input_invalid');
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  query=query.trim();const timeout=AbortSignal.timeout(timeoutMs),combined=signal?AbortSignal.any([signal,timeout]):timeout;
  try{
   let response;
   // Rebuild a fixed query for the regional endpoint; never follow provider-supplied redirects.
   for(const host of ['www.bing.com','cn.bing.com']){
    const url=new URL('https://'+host+'/search');url.searchParams.set('q',query);url.searchParams.set('count',String(maxResults));
    response=await fetcher(url.href,{signal:combined,redirect:'error',headers:{Accept:'text/html','User-Agent':'MindStellar/1.0 (personal search)'}});
    if(response.status>=300&&response.status<400){await boundedText(response);continue;}
    break;
   }
   if(!response?.ok){if(response?.body)await boundedText(response);throw advisorError('web_search_unavailable');}
   const html=await boundedText(response),results=[],seen=new Set();
   for(const match of html.matchAll(/<li\b[^>]*class=["'][^"']*\bb_algo\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)){
    const heading=match[1].match(/<h2\b[^>]*>[\s\S]*?<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if(!heading)continue;const url=sourceUrl(heading[1]),title=textOf(heading[2],240);
    if(!url||!title||seen.has(url))continue;seen.add(url);
    const snippet=match[1].match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]??'';
    results.push({title,url,snippet:textOf(snippet,1200)});if(results.length>=maxResults)break;
   }
   // A challenge or changed markup must not masquerade as a successful empty search.
   if(!results.length)throw advisorError('web_search_response_invalid');
   return {query,provider:'bing',results,searchedAt:new Date().toISOString(),untrusted:true};
  }catch(error){
   if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
   if(timeout.aborted)throw advisorError('request_timeout');
   if(error?.code?.startsWith('web_search_'))throw error;
   throw advisorError('web_search_unavailable');
  }
 };
}
