import {createSkillTreeService} from './skill-tree-service.mjs';
import {initializeSkillTreeUI} from './skill-tree-ui.mjs';
import {createSkillTreeHost} from './skill-tree-host.mjs';

export function initializeSkillTreeRuntime(api){
 const bridge=api.skillTreeBridge;
 const enabled=()=>{const p=api.getState().settings?.plugins?.['skill-tree'];return p?.status==='installed'&&p.enabled;};
 const service=createSkillTreeService({...api,isEnabled:enabled},{legacyTreeData:bridge.legacyTreeData});
 const host=createSkillTreeHost(api,service,bridge);
 let ui,error,initialized=false,adapters={};const listeners=new Set(),adapterSubscriptions=new Map();
 const proxy=kind=>new Proxy({subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},isEnabled:()=>adapters[kind]?.isEnabled?.()??false},{get:(target,key)=>key in target?target[key]:adapters[kind]?.[key]?.bind(adapters[kind])});
 function render(){if(!initialized){bridge.renderStatus?.(error?'error':'loading');return;}if(enabled())ui.render();else{ui.destroy();ui=makeUI();document.querySelector('#page-tree')?.replaceChildren();}}
 const makeUI=()=>initializeSkillTreeUI(api,{service,onStartLearning:host.startLearning,onRecordLearning:host.recordLearning,knowledge:proxy('knowledge'),advisor:proxy('advisor')});
 function fail(cause){initialized=false;error=cause;bridge.renderStatus?.('error');api.toast('技能树暂时不可用，请重试');}
 const ready=service.initialize().then(()=>{initialized=true;ui=makeUI();bridge.refresh();return service.readSnapshot();}).catch(fail);
 return {...host,service,ready,render,
  isReady:()=>initialized,error:()=>error,
  openNode:id=>{if(initialized&&enabled())ui.openNode(id);},
  renderSettings:element=>{if(initialized)ui.renderSettings(element);},
  refresh:()=>{initialized=false;error=null;ui?.destroy();ui=null;bridge.renderStatus?.('loading');return service.initialize().then(()=>{initialized=true;error=null;ui=makeUI();render();bridge.refresh();}).catch(fail);},
  setAdapters(next){
   for(const [kind,adapter] of Object.entries(next)){
    adapterSubscriptions.get(kind)?.();adapters[kind]=adapter;
    adapterSubscriptions.set(kind,adapter?.subscribe?.(()=>{for(const fn of listeners)fn();}));
   }
   for(const fn of listeners)fn();
  },
  destroy:()=>{ui?.destroy();for(const unsubscribe of adapterSubscriptions.values())unsubscribe?.();adapterSubscriptions.clear();}
 };
}
