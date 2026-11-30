import {advisorError} from './ai-advisor-errors.mjs';
import {createAdvisorConnection} from './ai-advisor-connection.mjs';
const ACTIONS=['searchGitHubProjects','readGitHubProject','downloadDocument','searchWeb','status','listModels','testConnection','chat','usage','disconnect','syncBackground','pollBackground','transcribe','uninstall','authBegin','authStatus','authCancel','authSelect','authSignOut','connections','selectConnection','modelCatalog'];

export function createAdvisorTransport(options={}){
 const direct=createAdvisorConnection({fetch:options.fetch});
 const fetcher=options.fetch??globalThis.fetch;let backendProbe;
 function httpBackend(csrfToken=''){
  return {async request({action,payload={}}){
   const {signal,...safe}=payload;
   if(safe.audio instanceof Blob){if(safe.audio.size>650000)throw advisorError('audio_too_large');const bytes=new Uint8Array(await safe.audio.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);safe.audio={data:globalThis.btoa(binary),mimeType:safe.audio.type||'audio/webm'};}
   let response;try{response=await fetcher('/api/advisor',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-MindStellar-Request':'advisor',...(csrfToken?{'X-MindStellar-CSRF':csrfToken}:{})},body:JSON.stringify({action,payload:safe}),signal});}catch(error){if(error.name==='AbortError')throw error;throw advisorError('personal_backend_unreachable');}
   let result;try{result=await response.json();}catch{throw advisorError('personal_backend_unreachable');}
   if(!response.ok||result.ok!==true)throw advisorError(result.error==='session_required'?'personal_backend_unreachable':result.error??'personal_backend_unreachable',undefined,result.diagnostic);return result.data;
  }};
 }
 async function backend(){
  if(options.backend?.request)return options.backend;
  if(options.backend===true)return httpBackend(options.csrfToken);
  if(options.backend===false||options.native!==undefined)return null;
  const location=globalThis.location;if(location?.protocol!=='http:'||location.hostname!=='127.0.0.1')return null;
  backendProbe??=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2000);try{const response=await fetcher('/api/runtime',{credentials:'same-origin',signal:controller.signal});if(response.status===404)return null;if(!response.ok)throw advisorError('personal_backend_unreachable');const result=await response.json(),runtime=result.data??result;if(runtime.personalBackend!==true)throw advisorError('personal_backend_unreachable');return httpBackend(runtime.csrfToken);}catch{throw advisorError('personal_backend_unreachable');}finally{clearTimeout(timer);}})().catch(error=>{backendProbe=undefined;throw error;});
  return backendProbe;
 }
 async function request(action,input={}){
  const {signal,...payload}=input??{};if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const native=options.native===undefined?globalThis.window?.__mindstellarAdvisorNative:options.native;
  try{if(['searchWeb','downloadDocument','searchGitHubProjects','readGitHubProject'].includes(action)&&!native?.request&&!(await backend()))throw advisorError('web_search_backend_required');return await(native?.request?native:await backend()??direct).request({action,payload:signal===undefined?payload:{...payload,signal}});}
  catch(error){if(error.name==='AbortError')throw error;throw advisorError(error.code??error.message,undefined,error.diagnostic);}
 }
 const api=Object.fromEntries(ACTIONS.map(action=>[action,input=>request(action,input)]));
 api.configure=(config,credential)=>request('configure',{config,credential});
 for(const action of ['listModels','testConnection','usage','disconnect'])api[action]=config=>request(action,config?{config}:{});
 return Object.freeze(api);
}
