import {createSkillTreeService} from './skill-tree-service.mjs';
import {initializeSkillTreeUI} from './skill-tree-ui.mjs';
import {createSkillTreeHost} from './skill-tree-host.mjs';
import {createSkillTaskLinks} from './skill-tree-task-links.mjs';
import {createSkillNodePicker} from './skill-tree-node-picker.mjs';

export function initializeSkillTreeRuntime(api){
 const bridge=api.skillTreeBridge;
 const enabled=()=>{const p=api.getState().settings?.plugins?.['skill-tree'];return p?.status==='installed'&&p.enabled;};
 const service=createSkillTreeService({...api,isEnabled:enabled},{legacyTreeData:bridge.legacyTreeData});
 const host=createSkillTreeHost(api,service,bridge);
 const taskLinks=createSkillTaskLinks(api,service,bridge);
 let ui,error,initialized=false,adapters={};const listeners=new Set(),adapterSubscriptions=new Map();
 const proxy=kind=>new Proxy({subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},isEnabled:()=>adapters[kind]?.isEnabled?.()??false},{get:(target,key)=>key in target?target[key]:adapters[kind]?.[key]?.bind(adapters[kind])});
 function render(){if(!initialized){bridge.renderStatus?.(error?'error':'loading');return;}if(enabled())ui.render();else{ui.destroy();ui=makeUI();document.querySelector('#page-tree')?.replaceChildren();}}
 const makeUI=()=>initializeSkillTreeUI(api,{service,onStartLearning:host.startLearning,onRecordLearning:host.recordLearning,taskLinks,knowledge:proxy('knowledge'),advisor:proxy('advisor')});
 function fail(cause){initialized=false;error=cause;bridge.renderStatus?.('error');api.toast('技能树暂时不可用，请重试');}
 const ready=service.initialize().then(()=>{initialized=true;ui=makeUI();bridge.refresh();return service.readSnapshot();}).catch(fail);
 return {...host,service,ready,render,taskLinks,renderNodePicker:(element,options)=>createSkillNodePicker(element,{...options,service}),
  isReady:()=>initialized,error:()=>error,
  diagnostic:()=>{const d=api.getState().skillTree;return {component:'skill-tree',ready:initialized,error:error?{name:error.name,message:error.message,stack:error.stack}:null,version:d?.version,migrationVersion:d?.migration?.version,counts:Object.fromEntries(['trees','nodes','phases','allocations','accessGrants'].map(k=>[k,Array.isArray(d?.[k])?d[k].length:null]))};},
  openNode:id=>{if(initialized&&enabled())return ui.openNode(id);},
  async locateSearchResult(id){
   await ready;
   if(!initialized)throw Error('技能树定位尚未就绪，请刷新重试');
   if(!enabled())throw Error('技能树已停用，请先启用');
   if(document.querySelector('.skill-dialog[open]'))throw Error('请先保存或取消技能树中未保存的编辑');
   const node=api.getState().skillTree?.nodes?.find(n=>n.id===id&&!n.archived);
   if(!node)throw Error('技能节点已删除或归档，请刷新搜索');
   render();await ui.openNode(id);
   const target=[...document.querySelectorAll('[data-skill-node]')].find(el=>el.dataset.skillNode===id);
   if(!target)throw Error('技能节点无法定位，请检查所属技能树');
   target.classList.add('global-search-highlight');setTimeout(()=>target.classList.remove('global-search-highlight'),6000);return true;
  },
  renderSettings:element=>{if(initialized)ui.renderSettings(element);},
  refresh:()=>{initialized=false;error=null;ui?.destroy();ui=null;bridge.renderStatus?.('loading');return service.initialize().then(()=>{initialized=true;error=null;ui=makeUI();render();bridge.refresh();}).catch(fail);},
  setAdapters(next){
   for(const [kind,adapter] of Object.entries(next)){
    adapterSubscriptions.get(kind)?.();adapters[kind]=adapter;
    adapterSubscriptions.set(kind,adapter?.subscribe?.(()=>{for(const fn of listeners)fn();}));
   }
   for(const fn of listeners)fn();
  },
  destroy:()=>{ui?.destroy();taskLinks.destroy();for(const unsubscribe of adapterSubscriptions.values())unsubscribe?.();adapterSubscriptions.clear();}
 };
}
