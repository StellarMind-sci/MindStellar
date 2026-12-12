import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {access,mkdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';

const STALE_MS=8000,LEASE_MS=15000,MAX_SESSION_MS=8*60*60*1000;
const browserProcess={ 'chrome.exe':'chrome','msedge.exe':'edge' };
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function invalid(){throw new Error('flow_request_invalid');}
function website(value,allowedOrigin=null){
 if(typeof value!=='string'||value.length>2048||/[\s\\]/.test(value))invalid();
 const url=new URL(value.includes('://')?value:'https://'+value);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname||(url.port&&url.origin!==allowedOrigin)||url.hostname.startsWith('['))invalid();
 return {host:url.hostname.toLowerCase(),path:url.pathname||'/',value:url.origin+(url.pathname||'/')};
}
export function normalizeFlowRules(rules){
 if(!Array.isArray(rules)||rules.length>500)invalid();
 const seen=new Set();return rules.map(rule=>{
  if(!plain(rule)||Object.keys(rule).some(k=>!['kind','value','classification'].includes(k))||!['website','application'].includes(rule.kind)||!['allow','block','grey'].includes(rule.classification)||typeof rule.value!=='string')invalid();
  let value=rule.value;
  if(rule.kind==='website'){
   if(/[?#]/.test(value))invalid();const parsed=website(value);value=parsed.host+(parsed.path==='/'?'':parsed.path.replace(/\/$/,''));
  }else{value=value.toLowerCase();if(!/^[a-z0-9][a-z0-9_. -]{0,127}\.exe$/.test(value))invalid();}
  const key=rule.kind+':'+value;if(seen.has(key))invalid();seen.add(key);return {kind:rule.kind,value,classification:rule.classification};
 });
}
export function classifyFlowTarget(kind,value,rules){
 const normalized=normalizeFlowRules(rules);
 if(kind==='application')return normalized.find(rule=>rule.kind===kind&&rule.value===String(value).toLowerCase())?.classification??'grey';
 if(kind!=='website')invalid();const target=website(value);
 return normalized.filter(rule=>{if(rule.kind!=='website')return false;const parsed=website(rule.value);return target.host===parsed.host&&(parsed.path==='/'||target.path===parsed.path||target.path.startsWith(parsed.path.replace(/\/$/,'')+'/'));}).sort((a,b)=>b.value.length-a.value.length)[0]?.classification??'grey';
}
const sameToken=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));

/** In-memory observation only. No OS helper exists until explicit start(). */
export function createFlowMonitor({now=Date.now,nativeFactory=startNativeFlowMonitor,watchdog=true,appOrigin=()=>null,standalone=false}={}){
 let state=null,helper=null,generation=0,lastStatus=0,seq=0,events=[],lastTarget='',lastReady=false,lastPrompt='';
 const event=(type,extra={})=>{events.push({seq:++seq,type,at:now(),...extra});if(events.length>200)events.shift();};
 function stopInternal(reason='stopped'){
  generation++;lastPrompt='';const stopped=helper?.stop();helper=null;
  if(state){state.active=false;state.token=null;state.reason=reason;state.native.connected=false;state.extension.connected=false;state.ready=false;}
  return stopped;
 }
 function expire(){if(state?.active&&((!state.suspended&&now()-lastStatus>LEASE_MS)||now()-state.startedAt>MAX_SESSION_MS)){event('fault',{reason:'page_disconnected'});stopInternal('page_disconnected');}}
 function currentTarget(){
  if(!state)return;const browser=browserProcess[state.native.application];
  const extFresh=state.extension.lastSeen!==null&&now()-state.extension.lastSeen<=STALE_MS;
  const address=standalone?state.native.website:extFresh&&state.extension.browser===browser&&state.extension.url;
  const target=browser&&address?{kind:'website',value:address}:{kind:'application',value:state.native.application};
  if(!target.value||state.native.locked||state.suspended){syncPrompt();return;}
  const classification=target.kind==='website'&&new URL(target.value).origin===appOrigin()?'allow':classifyFlowTarget(target.kind,target.value,state.rules),key=JSON.stringify({...target,classification});
  if(key!==lastTarget){lastTarget=key;state.current={...target,classification,noticePhase:state.noticePhase??'active',enteredAt:now(),eventId:state.sessionId+':'+(seq+1),deadline:classification==='block'?now()+15000:null};event('target',state.current);}syncPrompt();
 }
 function syncPrompt(){
  const target=state?.current,visible=state?.ready&&!state.native.locked&&!state.suspended&&target&&(standalone||target.kind==='application'&&!browserProcess[target.value])&&target.classification!=='allow'&&target.noticePhase!=='ended';
  const key=visible?JSON.stringify(target):'';if(key===lastPrompt)return;lastPrompt=key;
  if(visible)helper?.prompt?.({...target,sessionId:state.sessionId});else helper?.dismiss?.();
 }
 function action(payload){
  expire();refresh();
  if(!state?.active||!state.ready||state.native.locked||state.suspended||!plain(payload)||payload.sessionId!==state.sessionId||payload.eventId!==state.current?.eventId||!['allow','block','return'].includes(payload.choice)||state.current.classification==='allow'||state.current.noticePhase==='ended')throw new Error('flow_session_expired');
  if(payload.token!==undefined&&!sameToken(payload.token,state.token))throw new Error('flow_session_expired');
  const target={...state.current};
  if(payload.choice==='return'){event('return',{sessionId:state.sessionId,eventId:target.eventId});helper?.dismiss?.();}
  else {
   const rule=normalizeFlowRules([{kind:target.kind,value:target.value,classification:payload.choice}])[0];
   event('choice',{sessionId:state.sessionId,eventId:target.eventId,rule});
   state.rules=[...state.rules.filter(r=>r.kind!==rule.kind||r.value!==rule.value),rule];refresh();
  }
  return status();
 }
 function refresh(){
  if(!state?.active)return;
  state.native.connected=state.native.lastSeen!==null&&now()-state.native.lastSeen<=STALE_MS;
  state.extension.connected=state.extension.lastSeen!==null&&now()-state.extension.lastSeen<=STALE_MS;
  const foregroundBrowser=browserProcess[state.native.application],paired=!foregroundBrowser||foregroundBrowser===state.extension.browser;
  const websiteAvailable=!foregroundBrowser||!!state.extension.url;
  state.ready=state.native.connected&&(standalone||state.extension.connected&&paired&&websiteAvailable);
  if(state.ready!==lastReady){lastReady=state.ready;event(state.ready?'ready':'fault',{reason:state.ready?null:'monitor_disconnected'});}
  state.reason=state.ready?null:!state.native.connected?'native_unavailable':!paired?'browser_unpaired':!state.extension.connected?'extension_unavailable':'website_unavailable';
  currentTarget();
 }
 const timer=watchdog?setInterval(()=>{expire();refresh();},1000):null;timer?.unref();
 function status(){expire();if(state?.active)lastStatus=now();refresh();if(!state)return {active:false,ready:false,sessionId:null,native:{connected:false},extension:{connected:false},current:null,events:[],rules:[],reason:'not_started'};const {token,...safe}=state;return structuredClone({...safe,events});}
 return {
  async start({sessionId,rules=[]}={}){
   if(typeof sessionId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(sessionId))invalid();const normalized=normalizeFlowRules(rules);
   await stopInternal();const turn=++generation;events=[];seq=0;lastTarget='';lastReady=false;lastStatus=now();
   state={active:true,ready:false,sessionId,startedAt:now(),token:randomBytes(32).toString('base64url'),rules:normalized,native:{connected:false,lastSeen:null,application:null,locked:false},extension:{connected:false,lastSeen:null,browser:null,url:null},current:null,suspended:false,reason:'native_unavailable'};
   const token=state.token;
   try{
    const created=await nativeFactory(value=>{
     if(turn!==generation||!state?.active||!plain(value))return;
     if(value.type==='choice'){
      try{action(value);if(value.choice==='return')helper?.open?.(appOrigin());}catch{}return;
     }else if(value.type==='sample'){
      if(typeof value.application!=='string'||!/^[a-z0-9][a-z0-9_. -]{0,127}\.exe$/i.test(value.application))return;
     state.native.lastSeen=now();
     if(value.application.toLowerCase()!=='mindstellar-flow.exe'){
      state.native.application=value.application.toLowerCase();
      if(standalone){try{state.native.website=browserProcess[state.native.application]&&value.website?website(value.website,appOrigin()).value:null;}catch{state.native.website=null;}}
     }
      if(typeof value.locked==='boolean'&&value.locked!==state.native.locked){state.native.locked=value.locked;event(value.locked?'locked':'unlocked');}
     }else if(['locked','unlocked','suspend','resume'].includes(value.type)){
      // OS suspension stops JS/HTTP timers. Reopen the page lease on actual OS
      // resume evidence; never confuse elapsed sleep with a user closing the page.
      if(value.type==='resume')lastStatus=now();
      state.native.lastSeen=now();if(value.type==='locked'||value.type==='unlocked')state.native.locked=value.type==='locked';
      if(value.type==='suspend'||value.type==='resume')state.suspended=value.type==='suspend';event(value.type);
     }else if(value.type==='error'){state.native.lastSeen=null;event('fault',{reason:'native_unavailable'});}
     refresh();
    });
    if(turn!==generation){created?.stop();throw new Error('flow_start_cancelled');}helper=created;
   }catch{if(turn===generation){state.reason='native_unavailable';event('fault',{reason:'native_unavailable'});}}
   return {token,status:status()};
  },
  observe(payload){
   expire();if(!state?.active||!plain(payload)||Object.keys(payload).some(k=>!['token','browser','url'].includes(k))||!sameToken(payload.token,state.token))throw new Error('flow_session_expired');
   if(!['chrome','edge'].includes(payload.browser))invalid();const target=payload.url===null?null:website(payload.url,appOrigin());
   state.extension={connected:true,lastSeen:now(),browser:payload.browser,url:target?.value??null};refresh();return status();
  },
  rules(rules){expire();if(!state?.active)throw new Error('flow_session_expired');state.rules=normalizeFlowRules(rules);refresh();return status();},
  action,
  presentation(payload){
   expire();if(!state?.active||!plain(payload)||payload.sessionId!==state.sessionId||payload.eventId!==state.current?.eventId||!['active','paused','ended'].includes(payload.phase)||(payload.deadline!==null&&(!Number.isFinite(payload.deadline)||payload.deadline<0)))throw new Error('flow_session_expired');
   if(state.current.deadline!==payload.deadline||state.current.noticePhase!==payload.phase){
    state.noticePhase=payload.phase;state.current.deadline=payload.deadline;state.current.noticePhase=payload.phase;
    syncPrompt();
   }
   return status();
  },
  status,
  isActive(){expire();return state?.active===true;},
  async stop(){await stopInternal();return status();},
  async dispose(){if(timer)clearInterval(timer);await stopInternal();}
 };
}

const sourcePath=fileURLToPath(new URL('./flow-monitor.cs',import.meta.url));let compilation;
export function compileFlowMonitor(){
 if(process.platform!=='win32')return Promise.reject(new Error('flow_native_unsupported'));
 if(!compilation)compilation=(async()=>{
  const source=await readFile(sourcePath);const digest=createHash('sha256').update(source).update('address-v1').digest('hex').slice(0,24);
  const directory=path.join(os.tmpdir(),'MindStellar-flow',digest),executable=path.join(directory,'MindStellar-flow.exe');
  try{await access(executable);return executable;}catch{}await mkdir(directory,{recursive:true});
  const compiler=path.join(process.env.WINDIR??'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
  const desktopReferences=['UIAutomationClient.dll','UIAutomationTypes.dll','WindowsBase.dll'].map(name=>'/reference:'+path.join(path.dirname(compiler),'WPF',name));
  await new Promise((resolve,reject)=>{
   const child=spawn(compiler,['/nologo','/target:exe','/optimize+','/define:COMPONENT',...desktopReferences,'/out:'+executable,'/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Web.Extensions.dll',sourcePath],{windowsHide:true,shell:false,stdio:'ignore'});
   const timer=setTimeout(()=>{child.kill();reject(new Error('flow_compile_timeout'));},30000);child.once('error',()=>{clearTimeout(timer);reject(new Error('flow_native_unavailable'));});child.once('exit',code=>{clearTimeout(timer);code===0?resolve():reject(new Error('flow_compile_failed'));});
  });return executable;
 })().catch(error=>{compilation=null;throw error;});return compilation;
}
export async function startNativeFlowMonitor(onEvent,{executable:bundled,observeAddress=false}={}){
 const executable=bundled||await compileFlowMonitor();const child=spawn(executable,observeAddress?['--foreground-address']:[],{windowsHide:true,shell:false,stdio:['pipe','pipe','ignore']});
 const lines=createInterface({input:child.stdout});let stopped=false;
 let resolveClosed;const closed=new Promise(resolve=>{resolveClosed=resolve;});
 lines.on('line',line=>{if(line.length>1024||stopped)return;try{onEvent(JSON.parse(line));}catch{}});
 child.on('error',()=>{resolveClosed();onEvent({type:'error'});});child.on('exit',()=>{resolveClosed();lines.close();if(!stopped)onEvent({type:'error'});});child.stdin.on('error',()=>{});
 const send=value=>{if(!stopped)child.stdin.write(JSON.stringify(value)+'\n');};
 return {closed,prompt(value){send({...value,type:'prompt'});},dismiss(){send({type:'dismiss'});},open(url){if(typeof url==='string'&&/^http:\/\/127\.0\.0\.1:\d+$/.test(url))send({type:'open',url:url+'/'});},stop(){if(!stopped){stopped=true;lines.close();child.stdin.end();child.kill();}return closed;}};
}
