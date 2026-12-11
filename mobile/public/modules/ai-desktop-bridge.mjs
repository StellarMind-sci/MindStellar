import {advisorError} from './ai-advisor-errors.mjs';
let sequence=0;
/** DOM objects stay in this world. Only explicit JSON crosses the isolated preload. */
export function createDesktopAdvisorBridge({ipc}={}){
 return Object.freeze({platform:'windows',supportsSubscription:true,async request({action,payload={}}){
  const {signal,...safe}=payload,requestId='request-'+Date.now()+'-'+(++sequence);
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  if(safe.audio instanceof Blob){if(safe.audio.size>650000)throw advisorError('audio_too_large');const bytes=new Uint8Array(await safe.audio.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);safe.audio={data:globalThis.btoa(binary),mimeType:safe.audio.type||'audio/webm'};}
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const cancel=()=>{ipc.request({action:'cancelRequest',payload:{cancelRequestId:requestId},requestId:requestId+'-cancel'}).catch(()=>{});};
  signal?.addEventListener('abort',cancel,{once:true});
  try{const result=await ipc.request({action,payload:safe,requestId});if(signal?.aborted||result.error==='cancelled')throw new DOMException('Cancelled','AbortError');if(!result.ok)throw advisorError(result.error);return result.data;}
  finally{signal?.removeEventListener('abort',cancel);}
 }});
}
export function initializeDesktopAdvisorBridge(){
 if(globalThis.window?.__mindstellarDesktopIpc&&!window.__mindstellarAdvisorNative)window.__mindstellarAdvisorNative=createDesktopAdvisorBridge({ipc:window.__mindstellarDesktopIpc});
}
