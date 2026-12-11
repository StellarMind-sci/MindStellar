import {createPluginPackageStore,downloadPluginPackage,parsePluginPackage,sha256Text,PluginPackageError} from './plugin-packages.mjs';
import {createPluginLifecycle} from './plugin-lifecycle.mjs';
import {initializePluginMarketplace} from './plugin-marketplace.mjs';
import {accountPluginLibrary} from './account-plugin-library.mjs';
import {syncOfficialPlugins} from './official-plugin-sync.mjs';
import {activateSandboxPlugin} from './plugin-sandbox.mjs';
import {createStudyRecordCore} from './study-record-core.mjs';
import {OFFICIAL_PLUGIN_CATALOG} from './plugin-catalog.mjs';
import {experienceIcon} from './experience-ui.mjs';
import {isPackagedWorkspace} from './browser-release.mjs';
import {readPackagedPlugin} from './packaged-plugin.mjs';
import {isAndroid} from './browser-install.mjs';

export function initializePluginHost(api){
 const store=createPluginPackageStore(),core=createStudyRecordCore(api),scripts=new Map();let signature='',scheduled=false,disposed=false,evidenceResolver,market,manager;
 const isEnabled=id=>{const p=api.getState().settings?.plugins?.[id];return p?.status==='installed'&&p.enabled===true;};
 const error=()=>api.toast?.('插件未能载入，请在插件市场重试安装');
 const fallbackAdvisor={
  isInstalled:()=>false,getData:()=>api.getState().aiAdvisor||{config:{},conversations:[],messages:[],annotations:[]},
  stop:()=>{},hydrate:()=>{},notifyEvent:()=>{},suspendBackground:async()=>{},subscribe:()=>()=>{},confirmLeaveSettings:()=>true,
  renderVoiceSettings:()=>{},setSkillEvidenceResolver:resolver=>{evidenceResolver=resolver;},
  open:()=>{manager.open('ai-advisor').catch(error);return false;},openPage:()=>{manager.open('ai-advisor').catch(error);return false;},
 };
 function proxy(id,fallback){return new Proxy(fallback,{get(target,key){
  const runtime=lifecycle.getRuntime(id);
  if(id==='skill-tree'&&key==='isReady')return()=>isEnabled(id)?!!runtime?.isReady():true;
  if(key==='ready'&&id==='skill-tree')return isEnabled(id)?lifecycle.ensure(id).then(value=>value.ready):core.ready;
  if(key==='setSkillEvidenceResolver')return resolver=>{evidenceResolver=resolver;runtime?.setSkillEvidenceResolver(resolver);};
  if(key==='setPluginStatus')return (pluginId,status)=>status==='installed'?manager.install(pluginId):manager.uninstall(pluginId);
  if(key==='renderSettings'&&!runtime)return host=>{if(!host)return;host.innerHTML='<p role="status">'+(isEnabled(id)?'正在载入插件…':'请先安装并启用插件')+'</p>';if(isEnabled(id))return lifecycle.ensure(id).then(value=>{if(host.isConnected)value.renderSettings(host);}).catch(error);};
  const source=runtime||target,value=source[key];return typeof value==='function'?value.bind(source):value;
 }});}
 async function download(url,options){
  if(isPackagedWorkspace()){
   const entry=OFFICIAL_PLUGIN_CATALOG.find(item=>item.id===options.expectedId&&item.sha256===options.expectedSha256);
   if(!entry)throw Error('当前扩展没有此版本的官方插件。');
   return readPackagedPlugin(entry,options);
  }
  if(location.protocol!=='file:')return downloadPluginPackage(url,options);
  if(!window.__mindstellarPluginFiles?.read)throw new PluginPackageError('download_unsupported','请通过知星本机启动器打开应用，再安装官方插件。');
  options.onProgress?.({loaded:0,total:null,percent:null});const text=await window.__mindstellarPluginFiles.read(options.expectedId);
  if(options.signal?.aborted)throw new DOMException('安装已取消','AbortError');
  if(await sha256Text(text)!==options.expectedSha256)throw new PluginPackageError('integrity_mismatch','插件校验失败，请更新应用后重试。');
  const pkg=parsePluginPackage(text,{allowOfficial:true,expectedId:options.expectedId}),loaded=new TextEncoder().encode(text).length;options.onProgress?.({loaded,total:loaded,percent:100});return pkg;
 }
 const lifecycle=createPluginLifecycle(api,{catalog:OFFICIAL_PLUGIN_CATALOG,store,download,
  async activate(pkg){
   if(pkg.manifest.kind==='sandbox')return activateSandboxPlugin(api,pkg);
   const script=document.createElement('script');script.dataset.pluginCode=pkg.manifest.id;
   let module;
   if(isPackagedWorkspace()){
    const bundled=OFFICIAL_PLUGIN_CATALOG.find(entry=>entry.id===pkg.manifest.id&&entry.version===pkg.manifest.version);
    if(!bundled)throw Error('请在插件市场更新插件后重试。');
    module=(await import(new URL('plugins/'+bundled.id+'.mjs',document.baseURI).href)).default;
   }else{
    script.textContent=pkg.files['entry.js'];globalThis.MindStellarPluginModule=undefined;document.head.append(script);
    module=globalThis.MindStellarPluginModule;globalThis.MindStellarPluginModule=undefined;
   }
   if(typeof module?.activate!=='function'){script.remove();throw Error('插件入口未能载入，请重新安装');}
   let runtime;
   try{runtime=await module.activate(api,{host:manager,package:pkg});if(runtime?.ready){await runtime.ready;if(runtime.error?.())throw runtime.error();}scripts.set(pkg.manifest.id,script);if(pkg.manifest.id==='ai-advisor'&&evidenceResolver)runtime.setSkillEvidenceResolver(evidenceResolver);return runtime;}
   catch(cause){runtime?.dispose?.();runtime?.destroy?.();script.remove();throw cause;}
  },
  async beforeUninstall(id,runtime){
   if(id==='knowledge-base'&&runtime?.hasDraft?.())throw new PluginPackageError('unsaved_document','请先保存知识库中未保存的编辑，再卸载插件。');
   if(id==='ai-advisor'){
    if(runtime)await runtime.setPluginStatus(id,'not-installed');
    else if(api.getState().aiAdvisor?.config?.connection?.configured||api.getState().aiAdvisor?.config?.connection?.credentialStored)throw new PluginPackageError('cleanup_required','请先重新载入 AI 顾问并断开连接，再卸载插件。');
   }
  },
  async deactivate(id,runtime,reason){
   try{await runtime?.prepareDeactivate?.(reason);}catch(cause){
    if(id==='knowledge-base'){
     let restored=false;
     try{restored=(await api.commit(draft=>{draft.settings.plugins[id]={...draft.settings.plugins[id],status:'installed',enabled:true,version:OFFICIAL_PLUGIN_CATALOG.find(item=>item.id===id).version};}))!==false;}catch{}
     api.toast?.(restored?'知识库有未保存的编辑，请先保存再停用或卸载':'草稿仍保留在当前窗口。请先在插件设置中重新启用知识库，再保存编辑。');
    }
    throw new PluginPackageError('unsaved_document','请先保存知识库中未保存的编辑，再停用或卸载。');
   }
   const page=id==='skill-tree'?'tree':id==='knowledge-base'?id:id==='ai-advisor'?id:'plugin-'+id;
   if(document.getElementById('page-'+page)?.classList.contains('active'))api.workspace.navigate('learning-clock');
   await runtime?.dispose?.();await runtime?.destroy?.();scripts.get(id)?.remove();scripts.delete(id);
  },
  onChange:()=>{if(disposed)return;window.dispatchEvent(new CustomEvent('mindstellar-plugins-changed'));window.MindStellarExperience?.navigation?.refresh();window.MindStellarExperience?.skillTree?.render();market?.refresh();},
 });
 const advisor=proxy('ai-advisor',fallbackAdvisor),skillTree=proxy('skill-tree',core);
 // Existing tools keep one stable service reference across install/uninstall.
 api.skillTreeService=new Proxy({},{get:(_,key)=>{const service=lifecycle.getRuntime('skill-tree')?.service||core.service;return typeof service[key]==='function'?service[key].bind(service):service[key];}});
 const platform=isAndroid(window)?'android':'web';
 const shared=syncOfficialPlugins({library:accountPluginLibrary,catalog:OFFICIAL_PLUGIN_CATALOG.filter(p=>!p.platforms||p.platforms.includes(platform)),
  lifecycle,setting:id=>api.getState().settings?.plugins?.[id],hasPackage:id=>store.has(id),storage:window.localStorage,
  currentOwner:()=>window.__mindstellarStudyOwner||null,onError:(_id,cause)=>api.toast?.(cause.message)});
 manager={...lifecycle,store,advisor,skillTree,catalog:OFFICIAL_PLUGIN_CATALOG,
  importGeneratedPlugin(pkg,{signal,guard}={}){
   return lifecycle.importPackage(JSON.stringify(pkg),{signal,guard,createOnly:true});
  },
  install:(id,options)=>shared.edit(id,()=>lifecycle.install(id,options)),
  setEnabled:(id,enabled)=>shared.edit(id,()=>lifecycle.setEnabled(id,enabled)),
  uninstall:id=>shared.edit(id,()=>lifecycle.uninstall(id)),
  async open(id){const runtime=await lifecycle.ensure(id);if(id==='knowledge-base')runtime.open();if(id==='ai-advisor'){runtime.openPage();return api.workspace.navigate(id);}if(id==='skill-tree')return api.workspace.navigate(id);if(id==='knowledge-base')return api.workspace.navigate(id);return runtime.open();},
  async knowledgeWorkspace(){return (await lifecycle.ensure('knowledge-base')).workspace();},
  render:host=>market.render(host),
  focusBrowserCard:()=>market.focusCard('mindstellar-browser'),
  focusFlowCard:()=>market.focusCard('flow-focus'),
  async start(){if(disposed)return;signature=JSON.stringify(api.getState().settings?.plugins);const results=await lifecycle.reconcile();if(results.some(r=>r.status==='rejected'))error();return results;},
  async dispose(){disposed=true;shared.dispose();window.removeEventListener('mindstellar-state-changed',changed);market.dispose();await lifecycle.dispose();},
 };
 market=initializePluginMarketplace(api,{catalog:OFFICIAL_PLUGIN_CATALOG,store,sharedOfficial:true,install:manager.install,uninstall:manager.uninstall,setEnabled:manager.setEnabled,open:manager.open,importPackage:manager.importPackage,hasRuntime:manager.hasRuntime,
  async startPluginCreation(){const runtime=await lifecycle.ensure('ai-advisor');return runtime.startPluginCreation();}
 });
 function changed(){const next=JSON.stringify(api.getState().settings?.plugins);if(next===signature||scheduled||disposed)return;scheduled=true;queueMicrotask(()=>{scheduled=false;manager.start();});}
 window.addEventListener('mindstellar-state-changed',changed);
 if(!document.getElementById('plugin-host-style')){const style=document.createElement('style');style.id='plugin-host-style';style.textContent='.plugin-sandbox-page.active{display:flex;flex-direction:column;min-height:calc(100dvh - 32px)}.plugin-sandbox-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.plugin-sandbox-heading button{display:grid;place-items:center;width:40px;height:40px;border:1px solid var(--border);border-radius:10px;color:var(--text);background:var(--bg-card)}.plugin-sandbox-page iframe{width:100%;flex:1;min-height:70dvh;border:1px solid var(--border);border-radius:14px;background:var(--bg-card)}';document.head.append(style);}
 return manager;
}
