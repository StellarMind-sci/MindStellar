// Account intent never grants device permissions or imports third-party executable code.
export function createAccountPluginRestore({library,catalog,store,install,compatible=()=>true,onChange=()=>{},automatic=true}){
 let disposed=false,epoch=0,identity=null,scheduled=false,autoEnabled=false;const active=new Map(),attempted=new Set();
 const snapshot=()=>library.getSnapshot();
 const ready=s=>s?.supported&&s.signedIn&&s.status==='ready'&&!!s.owner;
 const signature=(s,item)=>JSON.stringify([s.owner,item.id,item.kind,item.enabled,catalog.find(p=>p.id===item.id)?.version]);
 const eligible=item=>item.kind==='official'&&catalog.some(p=>p.id===item.id&&compatible(p));
 function cancelInvalid(){
  const s=snapshot(),next=ready(s)?s.owner:null;
  if(next!==identity){identity=next;epoch++;attempted.clear();for(const job of active.values())job.controller.abort();}
  if(s.autoRestore&&!autoEnabled)attempted.clear();autoEnabled=s.autoRestore===true;
  for(const [id,job]of active){const item=s.items?.find(p=>p.id===id);if(!ready(s)||!item||signature(s,item)!==job.signature||job.automatic&&!s.autoRestore)job.controller.abort();}
  onChange();schedule();
 }
 async function restore(id,{automatic=false}={}){
  const s=snapshot(),item=s.items?.find(p=>p.id===id);
  if(!ready(s))throw Error('请先登录并等待账号插件清单加载完成。');
  if(!item||!eligible(item))throw Error('此插件需在本机单独安装或导入。');
  if(active.has(id))return active.get(id).promise;
  const token=epoch,controller=new AbortController(),key=signature(s,item),job={controller,signature:key,automatic,promise:null};
  const valid=()=>!disposed&&!controller.signal.aborted&&token===epoch&&ready(snapshot())&&signature(snapshot(),snapshot().items.find(p=>p.id===id)||{})===key;
  active.set(id,job);attempted.add(key);onChange();
  job.promise=(async()=>{
   const local=await store.list();if(!valid())throw new DOMException('账号已切换，恢复已取消','AbortError');
   // Existing code and device enablement belong to this device, not the account preference.
   if(local.some(p=>p.manifest.id===id))return {existing:true};
   await install(id,{signal:controller.signal,enabled:item.enabled===true});
   if(!valid())throw new DOMException('账号已切换，恢复已取消','AbortError');
   return {restored:true};
  })().finally(()=>{if(active.get(id)===job)active.delete(id);onChange();schedule();});
  return job.promise;
 }
 function schedule(){if(!automatic||disposed||scheduled)return;scheduled=true;queueMicrotask(async()=>{
  scheduled=false;const s=snapshot();if(!ready(s)||!s.autoRestore)return;
  for(const item of s.items){
   if(disposed||snapshot().owner!==s.owner||!snapshot().autoRestore)break;
   const key=signature(s,item);if(!eligible(item)||attempted.has(key)||active.has(item.id))continue;
   attempted.add(key);
   try{await restore(item.id,{automatic:true});}catch(error){if(error.name!=='AbortError'&&snapshot().owner===s.owner)onChange({id:item.id,error});}
  }
 });}
 const unsubscribe=library.subscribe(cancelInvalid);cancelInvalid();
 return {restore,isRestoring:id=>active.has(id),isCompatible:eligible,dispose(){disposed=true;epoch++;unsubscribe();for(const job of active.values())job.controller.abort();}};
}
