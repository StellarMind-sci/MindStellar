import {replica} from './study-replica.mjs';
import {applyStudyRow,changesBetween,recordBatches,nextStamp,studyProjection} from './study-record-sync.mjs';
import {isPackagedWorkspace} from './browser-release.mjs';
import {ACCOUNT_CURRENT,ACCOUNT_LAST,ACCOUNT_INDEX} from './account-session-store.mjs';

const ownerKey='mindstellar.study.owner';
const official='https://mindstellar.pages.dev';
function extension(method,params){
 if(isPackagedWorkspace())return chrome.runtime.sendMessage({channel:'study-account',method,params}).then(reply=>{if(!reply?.ok)throw Error('请重新连接账号。');return reply.result;});
 if(location.origin!==official||!document.documentElement.dataset.mindstellarStudyLink)return Promise.resolve(null);
 return new Promise((resolve,reject)=>{
  const id=crypto.randomUUID();
  const finish=()=>{clearTimeout(timer);document.removeEventListener('mindstellar-study-response',receive);};
  const receive=event=>{if(event.detail?.id!==id)return;finish();event.detail.ok?resolve(event.detail.result):reject(Error('浏览器未响应'));};
  const timer=setTimeout(()=>{finish();reject(Error('浏览器未响应'));},3500);
  document.addEventListener('mindstellar-study-response',receive);
  document.dispatchEvent(new CustomEvent('mindstellar-study-request',{detail:{method,id,params}}));
 });
}
export function initializeStudySync(account,api){
 const panel=isPackagedWorkspace(),owner=window.__mindstellarStudyOwner||null;
 const previousSelection=localStorage.getItem(ACCOUNT_LAST);
 let previousOwners=[];
 try{previousOwners=JSON.parse(localStorage.getItem(ACCOUNT_INDEX)||'[]');}catch{}
 let user=null,verified=false,switching=false,remoteBusy=false,localBusy=false,again=false,clock='';
 const listeners=new Set(),known=new Map(),cloudSeen=new Map(),sharedSeen=new Map(),pendingLocal=new Map();
 let baseline=structuredClone(studyProjection(api.getState()));
 const active=()=>!switching&&owner!==null&&(localStorage.getItem(ownerKey)||null)===owner;
 const seed=owner&&localStorage.getItem('mindstellar.study.seed/'+owner)==='1'?(async()=>{
  const previous=await replica('merge',{owner,entries:[]});
  const existing=new Set(previous.map(row=>row.key));
  // Historical data fills gaps only. Every normal cloud edit has a later stamp.
  const entries=[...baseline].filter(([key])=>!existing.has(key)).map(([key,value])=>({key,value,stamp:'0000000000000-'+crypto.randomUUID()}));
  await replica('merge',{owner,entries});localStorage.removeItem('mindstellar.study.seed/'+owner);
 })():Promise.resolve();
 const rows=async()=>{await seed;return owner?replica('merge',{owner,entries:[]}):[];};
 function identity(state){
  if(switching||state.status==='loading')return;
  if(state.status==='logout-pending'){
   verified=false;user=null;
   if(!panel)void extension('select',{user:null}).catch(()=>{});
   return;
  }
  const signedIn=state.status==='signed-in'&&state.user;
  const cleared=state.status==='deleting'||state.status==='signed-out'&&(panel||!localStorage.getItem(ACCOUNT_LAST));
  if(!signedIn&&!cleared)return;
  // Complete the SDK handoff / remote revocation before replacing the application
  // document; navigating during setSession aborts other work owned by its lock.
  if(state.busy&&(state.user?.id||null)!==owner)return;
  // An SDK subscription on a tab for A can finish after B was selected in
  // another tab. Only the latest canonical selection may update the mirror.
  if(!panel&&signedIn&&localStorage.getItem(ACCOUNT_LAST)!==state.user.id)return;
  user=signedIn?{id:state.user.id,name:state.user.name,email:state.user.email}:null;
  verified=true;
  if(!panel)void extension('select',{user}).catch(()=>{});
  const next=user?.id||null;
  if(next!==owner){
   if(switching)return;switching=true;
   if(!panel&&!owner&&next&&previousSelection===next&&previousOwners.length===1&&previousOwners[0]?.id===next&&
     !localStorage.getItem('mindstellar.study.legacy-owner')){
    const old=localStorage.getItem('studyCockpitData_v2'),slot='studyCockpitData_v2/'+encodeURIComponent(next);
    if(old&&!localStorage.getItem(slot)){
     localStorage.setItem(slot,old);
     localStorage.setItem('mindstellar.study.seed/'+next,'1');
     localStorage.setItem('mindstellar.study.legacy-owner',next);
    }
   }
   if(next)localStorage.setItem(ownerKey,next);else localStorage.removeItem(ownerKey);
   // The old account's timers, editor frames and in-memory plugin state must be disposed together.
   location.reload();
  }else if(!switching)void tick();
 }
 function mergeInMemory(records){
  if(!active())return;
  const changed=records.filter(row=>(known.get(row.key)?.stamp||'')<row.stamp&&(pendingLocal.get(row.key)||'')<=row.stamp);
  if(!changed.length)return;
  const study=changed.filter(row=>!row.key.startsWith('knowledge/'));
  if(study.length){
   const state=structuredClone(api.getState());
   for(const row of study)applyStudyRow(state,row);
   baseline=structuredClone(studyProjection(state));
   window.__mindstellarPageBridge.replaceState(state);
   window.__mindstellarPageBridge.save({kind:'account-sync'});
   api.refresh();
  }
  for(const row of changed){
   known.set(row.key,row);if(row.stamp>clock)clock=row.stamp;
   for(const fn of listeners)fn(row);
  }
 }
 async function share(entries){
  const outgoing=entries.filter(row=>sharedSeen.get(row.key)!==row.stamp);
  const batches=recordBatches(outgoing);if(!batches.length)batches.push([]);
  for(const batch of batches){
   if(!active())return;
   const seen=Object.fromEntries([...known].map(([key,row])=>[key,row.stamp]));
   const remote=await extension('merge',{owner,entries:batch,seen});
   if(!remote)return;
   for(const row of [...batch,...remote])sharedSeen.set(row.key,row.stamp);
   await absorb(remote);
  }
 }
 async function write(changes){
  if(!active()||!changes.length)return;
  const entries=changes.map(row=>({...row,stamp:clock=nextStamp(clock)}));
  for(const row of entries)pendingLocal.set(row.key,row.stamp);
  // Submit to the extension during the user action, even when this tab closes
  // before the IndexedDB transaction on the web origin finishes.
  const mirroring=share(entries).catch(()=>{});
  const saved=await replica('merge',{owner,entries});
  for(const row of entries)if(pendingLocal.get(row.key)===row.stamp)pendingLocal.delete(row.key);
  if(!active())return;
  mergeInMemory(saved);
  await mirroring;
  void tick();
 }
 async function absorb(entries){
  if(active()&&entries.length)mergeInMemory(await replica('merge',{owner,entries}));
 }
 function capture(event){
  if(!active()||event.detail?.kind==='account-sync')return;
  const after=structuredClone(studyProjection(api.getState())),changes=changesBetween(baseline,after);
  baseline=after;
  if(changes.length)void write(changes).catch(()=>api.toast('学习记录已保存在设备上，请检查可用存储空间。'));
 }
 async function cloud(){
  if(remoteBusy||!verified||user?.id!==owner||!active()||!navigator.onLine)return;
  remoteBusy=true;
  try{
   const local=await rows();
   const outgoing=local.filter(row=>cloudSeen.get(row.key)!==row.stamp);
   const received=await account.studyExchange(owner,outgoing,Object.fromEntries(cloudSeen));
   if(!active())return;
   await absorb(received);
   for(const row of received)cloudSeen.set(row.key,row.stamp);
   if(received.length)await share(received).catch(()=>{});
   window.dispatchEvent(new Event('mindstellar-study-synced'));
  }catch{/* Durable changes are retried on focus, reconnection and the next poll. */}
  finally{remoteBusy=false;}
 }
 async function tick(){
  if(!active())return;
  if(localBusy){again=true;return;}
  localBusy=true;
  try{
   const local=await rows();mergeInMemory(local);
   await share(local).catch(()=>{});
  }finally{localBusy=false;if(again){again=false;queueMicrotask(tick);}}
  void cloud();
 }
 window.addEventListener('mindstellar-state-changed',capture);
 account.subscribe(identity);
 document.addEventListener('mindstellar-study-link-ready',()=>{if(verified)identity(account.getState());});
 window.addEventListener('storage',event=>{
  if(event.key===ownerKey&&(event.newValue||null)!==owner){switching=true;location.reload();}
  if(!panel&&event.key===ACCOUNT_LAST&&(sessionStorage.getItem(ACCOUNT_CURRENT)||'')!==(event.newValue||'')){
   sessionStorage.setItem(ACCOUNT_CURRENT,event.newValue||'');switching=true;location.reload();
  }
 });
 window.addEventListener('online',tick);window.addEventListener('focus',tick);
 setInterval(tick,5000);
 identity(account.getState());void tick();
 return {owner,write,rows,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},refresh:tick};
}
