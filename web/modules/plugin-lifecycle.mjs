import {downloadPluginPackage,parsePluginPackage,validatePluginPackage,sha256Text,PluginPackageError} from './plugin-packages.mjs';

export function createPluginLifecycle(api,{catalog,store,activate,deactivate,beforeUninstall=async()=>{},download=downloadPluginPackage,onChange=()=>{}}) {
 const entries=new Map(catalog.map(item=>[item.id,item])),runtimes=new Map(),queues=new Map(),manifests=new Map();
 let disposed=false,disposing;
 const assertLive=()=>{if(disposed)throw new DOMException('插件宿主已关闭','AbortError');};
 const setting=id=>api.getState().settings?.plugins?.[id];
 const enabled=id=>setting(id)?.status==='installed'&&setting(id).enabled===true;
 function enqueue(id,work){
  if(disposed)return Promise.reject(new DOMException('插件宿主已关闭','AbortError'));
  const result=(queues.get(id)||Promise.resolve()).catch(()=>{}).then(()=>{assertLive();return work();});queues.set(id,result);
  result.finally(()=>{if(queues.get(id)===result)queues.delete(id);}).catch(()=>{});return result;
 }
 async function setState(id,value){
  const saved=await api.commit(draft=>{draft.settings||={};draft.settings.plugins||={};if(value===undefined)delete draft.settings.plugins[id];else draft.settings.plugins[id]=structuredClone(value);});
  if(saved===false)throw Error('插件状态未保存，请重试');
 }
 async function validateStored(pkg,id){
  const result=validatePluginPackage(pkg,{allowOfficial:true,expectedId:id});
  if(result.manifest.kind==='official'){
   const entry=entries.get(id);
   if(!entry||await sha256Text(JSON.stringify(result))!==entry.sha256)throw Error('插件校验失败，请在插件市场重新安装');
  }
  return result;
 }
 async function stop(id,reason){
  if(!runtimes.has(id))return;
  const runtime=runtimes.get(id);await deactivate(id,runtime,reason);runtimes.delete(id);onChange();
 }
 async function start(pkg){
  assertLive();
  const id=pkg.manifest.id;
  if(runtimes.has(id))return runtimes.get(id);
  const runtime=await activate(pkg);if(disposed){await deactivate(id,runtime,'dispose');assertLive();}runtimes.set(id,runtime);manifests.set(id,pkg.manifest);onChange();return runtime;
 }
 async function ensureNow(id){
  assertLive();
  if(!enabled(id))throw Error('请先安装并启用插件');
  if(runtimes.has(id))return runtimes.get(id);
  let pkg=await store.get(id);
  const currentEntry=entries.get(id);
  if(!pkg||(currentEntry&&pkg.manifest?.version!==currentEntry.version)){
   const entry=entries.get(id);if(!entry)throw Error('插件包不在本机，请重新导入');
   pkg=await download(entry.url,{expectedSha256:entry.sha256,expectedId:id});
   assertLive();
   // A restore or uninstall can supersede a slow legacy download.
   if(!enabled(id))throw Error('插件状态已改变，请重新打开');
   await store.put(pkg);
  }
  pkg=await validateStored(pkg,id);
  if(!enabled(id))throw Error('插件状态已改变，请重新打开');
  if(setting(id).version!==pkg.manifest.version)await setState(id,{...setting(id),version:pkg.manifest.version});
  if(!enabled(id))throw Error('插件状态已改变，请重新打开');
  return start(pkg);
 }
 async function persistInstall(pkg,{signal,enabled:initialEnabled=true,createOnly=false,guard}={}){
  const id=pkg.manifest.id,previous=await store.get(id),prior=structuredClone(setting(id));let statePublished=false,packageWritten=false;
  const checkAbort=()=>{assertLive();if(signal?.aborted||guard?.()===false)throw new DOMException('安装已取消','AbortError');};checkAbort();
  if(createOnly && (previous || prior?.status==='installed' || [...entries.values()].some(entry=>entry.name.trim()===pkg.manifest.name.trim())))
   throw new PluginPackageError('plugin_exists','本机已有同名或同标识插件，请使用其他名称和标识。');
  await stop(id,'replace');
  try{
   checkAbort();await store.put(pkg,{createOnly});packageWritten=true;checkAbort();
   await setState(id,{...prior,status:'installed',enabled:initialEnabled===true,visible:prior?.status==='installed'?prior.visible!==false:true,version:pkg.manifest.version});statePublished=true;
   checkAbort();
   const runtime=initialEnabled===true?await start(pkg):null;checkAbort();onChange();return runtime;
  }catch(error){
   await stop(id,'failed').catch(()=>{});
   if(statePublished)await setState(id,prior).catch(()=>{});
   if(packageWritten)try{if(previous)await store.put(previous);else await store.remove(id);}catch{/* An inactive orphan is never executed; retry can repair it. */}
   if(!disposed&&previous&&enabled(id))await ensureNow(id).catch(()=>{});
   onChange();throw error;
  }
 }
 return {
  getRuntime:id=>runtimes.get(id),hasRuntime:id=>runtimes.has(id),
  descriptors:()=>[...manifests.values()].map(value=>structuredClone(value)),
  install(id,options={}){return enqueue(id,async()=>{
   const entry=entries.get(id);if(!entry)throw Error('此插件需要通过文件导入');
   const cached=await store.get(id);
   if(cached&&enabled(id)){try{await validateStored(cached,id);return ensureNow(id);}catch{/* Explicit install repairs an outdated or damaged cached package. */}}
   const pkg=await download(entry.url,{...options,expectedSha256:entry.sha256,expectedId:id});return persistInstall(pkg,options);
  });},
  async importPackage(text,options={}){
   const pkg=parsePluginPackage(text),id=pkg.manifest.id;
   return enqueue(id,()=>{
    const prior=setting(id);
    const initialEnabled=prior?.status==='installed'?prior.enabled!==false:options.enabled!==false;
    return persistInstall(pkg,{...options,enabled:initialEnabled});
   });
  },
  ensure:id=>enqueue(id,()=>ensureNow(id)),
  setEnabled(id,value,{guard}={}){return enqueue(id,async()=>{
   if(guard?.()===false)throw new DOMException('账号已切换','AbortError');
   const prior=structuredClone(setting(id));if(prior?.status!=='installed')throw Error('请先安装插件');
   const enabledValue=Boolean(value);if(prior.enabled===enabledValue)return enabledValue?ensureNow(id):true;
   if(!enabledValue)await stop(id,'disabled');
   try{await setState(id,{...prior,enabled:enabledValue});if(enabledValue)await ensureNow(id);onChange();return true;}
   catch(error){await setState(id,prior).catch(()=>{});if(prior.enabled)await ensureNow(id).catch(()=>{});throw error;}
  });},
  uninstall(id,{guard}={}){return enqueue(id,async()=>{
   if(guard?.()===false)throw new DOMException('账号已切换','AbortError');
   const prior=structuredClone(setting(id));
   if(prior?.status!=='installed'&&!await store.get(id))return false;
   await beforeUninstall(id,runtimes.get(id));
   await stop(id,'uninstall');
   try{
    await setState(id,{...prior,status:'not-installed',enabled:false,visible:false,version:null});
    await store.remove(id);manifests.delete(id);onChange();return true;
   }catch(error){await setState(id,prior).catch(()=>{});if(enabled(id))await ensureNow(id).catch(()=>{});throw error;}
  });},
  async reconcile(){
   const ids=new Set([...Object.keys(api.getState().settings?.plugins||{}),...runtimes.keys()]);
   const results=await Promise.allSettled([...ids].map(id=>enqueue(id,async()=>{
    if(enabled(id))return ensureNow(id);
    await stop(id,'disabled');
    if(setting(id)?.status!=='installed'){await store.remove(id);manifests.delete(id);}
   })));
   onChange();return results;
  },
  dispose(){if(disposing)return disposing;disposed=true;return disposing=(async()=>{await Promise.allSettled([...queues.values()]);await Promise.allSettled([...runtimes.keys()].map(id=>stop(id,'dispose')));})();},
 };
}
