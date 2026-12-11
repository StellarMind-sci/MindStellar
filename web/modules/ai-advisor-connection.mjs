import {safeDiagnostic} from './ai-provider-diagnostics.mjs';
import {normalizeProviderConfig} from './ai-provider-catalog.mjs';
import {createProviderClient,AdvisorError} from './ai-provider-client.mjs';
import {createBackgroundWorker} from './ai-advisor-background.mjs';
import {ADVISOR_ERRORS} from './ai-advisor-errors.mjs';
import {createConnectionRegistry} from './ai-connection-registry.mjs';

const copy=value=>structuredClone(value);
const secretField=/^(api[-_]?key|key|token|accessToken|refreshToken|idToken|sessionToken|credential[s]?|authorization|password|secret|sttApiKey|usageApiKey)$/i;
function redact(value,secrets=[]){
 if(typeof value==='string'){for(const secret of secrets.filter(Boolean))for(const form of [secret,encodeURIComponent(secret),globalThis.btoa(unescape(encodeURIComponent(secret)))])value=value.split(form).join('[redacted]');return value;}
 if(Array.isArray(value))return value.map(item=>redact(item,secrets));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!secretField.test(key)).map(([key,item])=>[key,redact(item,secrets)]));
 return value;
}
function credentialOf(input){
 if(typeof input==='string')input={apiKey:input};const result={};
 for(const name of ['apiKey','sttApiKey'])if(input?.[name]){if(typeof input[name]!=='string'||input[name].length>4096||/[\r\n]/.test(input[name]))throw new AdvisorError('credential_invalid');result[name]=input[name];}
 return result;
}
const sameProvider=(a,b)=>a&&['providerId','protocol','region','baseUrl','authMode','accountId'].every(key=>a[key]===b[key]);

/** In-process only. No listener, pairing code, HTTP bridge or persistent browser secrets. */
function createSingleConnection({fetch:fetcher,provider=createProviderClient({fetch:fetcher}),vault,auth=null,persistent=false,runtime='browser',tickMs=1000,backgroundEnabled=true,notify=async()=>({status:'unsupported'})}={}){
 let memory=null;vault??={load:async()=>copy(memory),save:async value=>{memory=copy(value);},clear:async()=>{memory=null;}};
 const worker=createBackgroundWorker(),controllers=new Set(),backgroundControllers=new Set();
 let epoch=0,backgroundEpoch=0,mutation=Promise.resolve(),background=null,queue=[],marks={},timer=null,pumping=null,closed=false,installed=true,connectionStatus='disconnected',lastError=null,lastDiagnostic=null;
 const serial=fn=>{const work=mutation.then(fn);mutation=work.catch(()=>{});return work;};
 const ready=serial(async()=>{const saved=await vault.load();if(closed||!saved?.config)return;background=saved.background?worker.snapshot({...saved.background,jobs:saved.background.state?.aiAdvisor?.jobs??[]}):null;queue=Array.isArray(saved.queue)?saved.queue.slice(0,100):[];marks=saved.marks??{};if(background)await vault.save({...saved,background,queue,marks});schedule();});
 function pause(){if(timer)clearInterval(timer);timer=null;}
 function cancelBackground(){backgroundEpoch++;for(const controller of backgroundControllers)controller.abort();pause();}
 function cancel(){epoch++;for(const controller of controllers)controller.abort();cancelBackground();}
 function checkTicket(ticket,signal){if(ticket!==epoch||closed||signal?.aborted)throw new DOMException('Cancelled','AbortError');}
 async function saveBackground(ticket,bgTicket){const live=()=>ticket===epoch&&!closed&&(bgTicket===undefined||bgTicket===backgroundEpoch);if(!live())return;const record=await vault.load();if(record?.config&&live())await vault.save({...record,background,queue,marks});}
 async function pump(){
  if(!backgroundEnabled||!background?.enabled||closed||queue.length>=100)return;
  const ticket=epoch,bgTicket=backgroundEpoch,source=background,live=()=>ticket===epoch&&bgTicket===backgroundEpoch&&source===background&&!closed&&backgroundEnabled,plans=worker.evaluate(source,{now:new Date(),events:source.events,seen:Object.keys(marks)});
  for(const plan of plans){
   if(marks[plan.id]||!live())return;
   const record=await vault.load();if(!record?.config||!live())return;
   const controller=new AbortController();controllers.add(controller);backgroundControllers.add(controller);const timeout=setTimeout(()=>controller.abort(),60000);let result;
   try{const credential=await credentials(record),tools=worker.tools(source,plan);result=redact(await provider.chat(record.config,credential,{messages:worker.messages(source,plan),tools,signal:controller.signal}),Object.values(credential));const allowed=new Set(tools.map(tool=>tool.function?.name??tool.name));if(result.toolCalls.some(call=>!allowed.has(call.name)))result={text:'',toolCalls:[],usage:result.usage,error:'background_tool_denied'};}
   catch(error){if(controller.signal.aborted||!live())return;result={text:'',toolCalls:[],usage:null,error:Object.hasOwn(ADVISOR_ERRORS,error.code)?error.code:'provider_failed'};}
   finally{clearTimeout(timeout);controllers.delete(controller);backgroundControllers.delete(controller);}
   if(!live())return;
   let queued=null;
   await serial(async()=>{
    if(!live())return;
    const createdAt=new Date().toISOString(),noAction=!result.error&&!result.toolCalls.length&&result.text.trim()==='NO_ACTION';
    const jobEventId=plan.kind==='job'&&!result.error?'job-executed-'+plan.id:null;
    if(!noAction){queued={id:globalThis.crypto.randomUUID(),triggerId:plan.id,jobId:plan.jobId??null,kind:plan.kind,createdAt,status:result.error?'failed':'ready',requiresApproval:true,snapshot:copy(source.state),...(jobEventId?{jobEventId}:{}),...result};queue.push(queued);}
    marks[plan.id]=true;source.state.aiAdvisor.activity.push({type:'trigger',triggerId:plan.id,kind:plan.kind,jobId:plan.jobId??null,createdAt});
    const job=source.state.aiAdvisor.jobs.find(item=>item.id===plan.jobId);if(job)job.lastRunAt=createdAt;
    if(jobEventId&&!source.events.some(event=>event.id===jobEventId))source.events.push({type:'job.executed',id:jobEventId,jobId:plan.jobId??null,createdAt});
    if(plan.kind==='event')source.events=source.events.filter(event=>'event:'+event.type+':'+(event.id??event.createdAt??event.at)!==plan.id);
    const date=new Date(createdAt),day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-'),usage=source.state.aiAdvisor.usage;usage.daily??={};usage.daily[day]??={totalTokens:0};usage.daily[day].totalTokens+=result.usage?.totalTokens??0;
    await saveBackground(ticket,bgTicket);
   });
   if(!live())return;
   const meaningful=result.error||result.toolCalls.length||/^MEANINGFUL_CHANGE\s*:/i.test(result.text);
   if(queued&&!noActionNotification(result)&&meaningful&&source.state.aiAdvisor.config.notifications.enabled){
    let notification;try{const sent=await notify({title:'知星 AI 顾问',text:result.error?'后台分析失败，请检查连接。':result.toolCalls.length?'有新的顾问提案，等待你确认。':'顾问发现了有意义的变化。'});notification={status:['requested','unsupported','denied'].includes(sent?.status)?sent.status:'failed'};}catch{notification={status:'failed'};}
    await serial(async()=>{if(!live()||!queue.includes(queued))return;queued.notification=notification;await saveBackground(ticket,bgTicket);});
   }
  }
 }
 const noActionNotification=result=>!result.error&&!result.toolCalls.length&&result.text.trim()==='NO_ACTION';
 function schedule(){if(backgroundEnabled&&background?.enabled&&!timer){timer=setInterval(()=>{if(!pumping)pumping=pump().catch(()=>{}).finally(()=>{pumping=null;});},Math.max(25,tickMs));timer.unref?.();}}
 async function credentials(record){return record.config.authMode==='chatgpt'?{...record.credential,...await auth.credential(record.config.accountId)}:record.credential;}
 async function clear(){cancel();await vault.clear();background=null;queue=[];marks={};connectionStatus='disconnected';lastError=null;lastDiagnostic=null;}
 async function request({action,payload={}}={}){
  await ready;
  if(closed)throw new AdvisorError('advisor_runtime_closed');
  if(typeof action!=='string'||!payload||typeof payload!=='object'||Array.isArray(payload))throw new AdvisorError('request_invalid');
  if(action.startsWith('auth')){
   if(!auth)throw new AdvisorError('chatgpt_runtime_required');
   if(action==='authBegin')return auth.begin(payload);if(action==='authStatus')return auth.status(payload);if(action==='authCancel')return auth.cancel(payload);
   if(action==='authSelect'||action==='authSignOut'){cancel();return serial(async()=>{const result=await(action==='authSelect'?auth.select(payload):auth.signOut(payload));await clear();return result;});}
   throw new AdvisorError('action_unsupported');
  }
  if(action==='configure'){
   cancel();return serial(async()=>{
    const config=normalizeProviderConfig(payload.config),supplied=credentialOf(payload.credential),previous=await vault.load();
    if(config.authMode==='chatgpt'){if(!auth)throw new AdvisorError('chatgpt_runtime_required');if(supplied.apiKey)throw new AdvisorError('credential_invalid');await auth.credential(config.accountId);await auth.select({accountId:config.accountId});}
    const credential={...(sameProvider(previous?.config,config)?previous.credential:{}),...supplied};
    if(previous?.config?.stt?.endpoint!==config.stt?.endpoint&&!supplied.sttApiKey)delete credential.sttApiKey;
    if(config.authMode!=='chatgpt'&&['openai','anthropic','deepseek','zai','google','openrouter'].includes(config.providerId)&&!credential.apiKey)throw new AdvisorError('provider_credentials_rejected');
    if(Object.values(credential).some(secret=>JSON.stringify(config).includes(secret)))throw new AdvisorError('secret_in_config');
    const sttOnly=sameProvider(previous?.config,config)&&previous.config.model===config.model&&previous.config.maxTokens===config.maxTokens&&!supplied.apiKey&&(JSON.stringify(previous.config.stt)!==JSON.stringify(config.stt)||Boolean(supplied.sttApiKey));
    if(sttOnly)await vault.save({...previous,config,credential,background,queue,marks},{activate:true});
    else{await vault.save({config,credential},{create:!previous?.config,activate:true});background=null;queue=[];marks={};}
    installed=true;connectionStatus='configured';lastError=null;lastDiagnostic=null;schedule();
    return {configured:true,connected:false,config,credentialStored:persistent&&Boolean(credential.apiKey||config.authMode==='chatgpt'),capabilities:{background:true,subscription:Boolean(auth),runtime}};
   }).finally(schedule);
  }
  if(action==='selectModel'){
   cancel();const ticket=epoch;return serial(async()=>{
    checkTicket(ticket,payload.signal);const record=await vault.load();checkTicket(ticket,payload.signal);if(!record?.config)throw new AdvisorError('not_configured');
    const config=normalizeProviderConfig({...record.config,model:payload.model});
    await vault.save({...record,config},{activate:true});connectionStatus='configured';lastError=null;lastDiagnostic=null;return {configured:true,config};
   }).finally(schedule);
  }
  if(action==='disconnect'||action==='uninstall'){cancel();return serial(async()=>{
   const record=await vault.load();let revocation={};
   if(action==='uninstall'&&auth){await auth.cancel();let confirmed=true;for(const account of (await auth.status()).accounts){const result=await auth.signOut({accountId:account.id});confirmed=result.remoteRevocationConfirmed===true&&confirmed;}revocation={remoteRevocationConfirmed:confirmed};}
   else if(record?.config?.authMode==='chatgpt'&&auth)revocation=await auth.signOut({accountId:record.config.accountId});
   await clear();if(action==='uninstall')installed=false;
   return {connected:false,...revocation,...(action==='uninstall'?{uninstalled:true,credentialsRevoked:true}:{})};
  });}
  if(action==='syncBackground'){
   const ticket=epoch;return serial(async()=>{
    checkTicket(ticket,payload.signal);const record=await vault.load();checkTicket(ticket,payload.signal);
    if(!installed||!record?.config)throw new AdvisorError('not_configured');
    if(payload.config){const supplied=normalizeProviderConfig(payload.config);if(!sameProvider(record.config,supplied)||JSON.stringify(supplied.stt)!==JSON.stringify(record.config.stt))throw new AdvisorError('configuration_mismatch');}
    cancelBackground();
    try{
     const next=worker.snapshot(payload),before=background?.state.aiAdvisor.config.permissions??{},after=next.state.aiAdvisor.config.permissions;
     const revoked=Object.keys(before).some(key=>before[key]===true&&after[key]!==true),nextBackground=worker.merge(revoked?null:background,next),nextQueue=revoked||!nextBackground.enabled?[]:queue,nextMarks=revoked||!nextBackground.enabled?{}:marks;
     if(!nextBackground.enabled)nextBackground.events=[];
     await vault.save({...record,background:nextBackground,queue:nextQueue,marks:nextMarks});checkTicket(ticket,payload.signal);
     background=nextBackground;queue=nextQueue;marks=nextMarks;return {backgroundRunning:backgroundEnabled&&background.enabled,jobs:background.state.aiAdvisor.jobs.length,snapshotSaved:true,runtime};
    }finally{schedule();}
   });
  }
  const ticket=epoch,record=await vault.load();
  if(action==='status')return {runtimeAvailable:true,runtime,installed,configured:Boolean(record?.config),connected:Boolean(record?.config)&&connectionStatus==='verified',connectionStatus:record?.config?connectionStatus==='disconnected'?'configured':connectionStatus:'disconnected',error:lastError,diagnostic:lastDiagnostic,config:record?.config??null,backgroundRunning:Boolean(backgroundEnabled&&background?.enabled&&!closed),supportsSubscription:Boolean(auth)};
  if(!installed||!record?.config)throw new AdvisorError('not_configured');
  let config=record.config;
  if(payload.config){const supplied=normalizeProviderConfig(payload.config);if(!sameProvider(config,supplied)||JSON.stringify(supplied.stt)!==JSON.stringify(config.stt))throw new AdvisorError('configuration_mismatch');config={...config,model:supplied.model||config.model};}
  if(payload.signal?.aborted||ticket!==epoch)throw new DOMException('Cancelled','AbortError');
  if(action==='pollBackground')return serial(async()=>{
   checkTicket(ticket,payload.signal);
   if(payload.ackIds!==undefined){if(!Array.isArray(payload.ackIds)||payload.ackIds.length>10000||payload.ackIds.some(id=>typeof id!=='string'))throw new AdvisorError('ack_invalid');const ids=new Set(payload.ackIds);queue=queue.filter(item=>!ids.has(item.id));await saveBackground(epoch);}
   return {results:copy(queue),backgroundRunning:Boolean(backgroundEnabled&&background?.enabled),observedAt:new Date().toISOString()};
  });
  const controller=new AbortController();controllers.add(controller);const onAbort=()=>controller.abort();payload.signal?.addEventListener('abort',onAbort,{once:true});const timeout=setTimeout(()=>controller.abort(),60000);
  try{
   const credential=action==='transcribe'?record.credential:await credentials(record);let result;
   if(action==='listModels')result=await provider.listModels(config,credential,controller.signal);
   else if(action==='testConnection')result=await provider.testConnection(config,credential,controller.signal);
   else if(action==='chat')result=await provider.chat(config,credential,{...payload,signal:controller.signal});
   else if(action==='usage')result=await provider.usage(config,credential,controller.signal);
   else if(action==='transcribe'){let audio=payload.audio;if(audio instanceof Blob){if(audio.size>650000)throw new AdvisorError('audio_too_large');const bytes=new Uint8Array(await audio.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);audio={data:globalThis.btoa(binary),mimeType:audio.type||'audio/webm'};}result=await provider.transcribe(config,credential,{audioBase64:audio?.data??audio?.base64??payload.audioBase64,mimeType:audio?.mimeType??payload.mimeType,signal:controller.signal});}
   else throw new AdvisorError('action_unsupported');
   if(controller.signal.aborted||ticket!==epoch)throw new DOMException('Cancelled','AbortError');
   if(['testConnection','chat'].includes(action)){connectionStatus=result?.ok===false?'failed':'verified';lastError=result?.ok===false?'provider_failed':null;lastDiagnostic=null;}
   return redact(result,Object.values(credential));
  }catch(error){if(controller.signal.aborted||ticket!==epoch)throw new DOMException('Cancelled','AbortError');if(['testConnection','chat'].includes(action)||['provider_credentials_rejected','provider_permission_denied','chatgpt_login_required','chatgpt_plan_permission_required'].includes(error.code)){connectionStatus='failed';lastError=Object.hasOwn(ADVISOR_ERRORS,error.code)?error.code:'provider_failed';lastDiagnostic=safeDiagnostic(error.diagnostic);}throw error;}
  finally{clearTimeout(timeout);controllers.delete(controller);payload.signal?.removeEventListener('abort',onAbort);}
 }
 return Object.freeze({request,setActive(value){if(backgroundEnabled===value)return;backgroundEnabled=value;if(!value)cancelBackground();else schedule();},async close(){closed=true;cancel();await mutation;await pumping;await auth?.close();}});
}
export function createAdvisorConnection(options={}){return createConnectionRegistry(options,createSingleConnection);}
