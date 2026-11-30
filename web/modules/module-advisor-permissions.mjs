import {LIBRARY_CAPABILITIES,moduleForCapability,setModuleCapability,libraryCapabilityAllowed} from './advisor-module-policy.mjs';
import {experienceIcon,escapeExperience as escape} from './experience-ui.mjs';

const css=`.module-permissions{min-width:0;margin:18px 0;border:1px solid var(--border);border-radius:16px;padding:18px;background:var(--bg-card);color:var(--text,var(--accent-ink))}.module-permissions h3{display:flex;align-items:center;gap:8px;margin:0 0 14px;font-size:calc(16px * var(--appearance-font-scale,1))}.module-permissions svg{width:19px;height:19px;flex-shrink:0}.module-permissions p{font-size:calc(12px * var(--appearance-font-scale,1));color:var(--text-muted);margin:8px 0}.module-permissions .mp-globals{padding:10px 0 14px;border-bottom:1px solid var(--border)}.module-permissions .mp-check{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;margin:0;padding:6px 0;width:auto;min-width:0;font-size:calc(13px * var(--appearance-font-scale,1));line-height:1.5;color:inherit}.module-permissions input[type=checkbox]{width:18px!important;height:18px!important;min-width:18px;flex:0 0 18px;padding:0;margin:0;accent-color:var(--accent)}.module-permissions input:focus-visible{outline:2px solid var(--accent-ink);outline-offset:3px}.module-permissions .mp-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(100px,auto);align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border)}.module-permissions .mp-row:last-child{border-bottom:0}.module-permissions .mp-kind{font-size:calc(11px * var(--appearance-font-scale,1));color:var(--text-muted);margin-left:26px}.module-permissions label:has(input:disabled){opacity:.55;cursor:not-allowed}.module-permissions details{padding:0!important;border:0!important;background:none!important;margin:10px 0 0!important}.module-permissions summary{cursor:pointer;font-weight:600;min-height:36px;padding:8px 0}.module-permissions [role=status]:empty{display:none}.module-permissions [data-error=true]{color:var(--danger,#a33232)}@media(max-width:520px){.module-permissions{padding:14px}.module-permissions .mp-row{grid-template-columns:minmax(0,1fr)}.module-permissions .mp-auto{margin-left:26px}.module-permissions .mp-kind{display:block}}`;
const titles={'knowledge-base':'知识库','skill-tree':'技能树'};
function toolsFor(advisor,id){
 if(id==='knowledge-base')return LIBRARY_CAPABILITIES.map(([name,label,kind])=>({name,label,kind}));
 return (advisor.getTools?.()||[]).filter(t=>moduleForCapability(t.function.name)===id).map(({function:t})=>({name:t.name,label:t.description.replace(/^预览/,'').replace(/；.*/,''),kind:t.name.endsWith('_read')?'read':t.name==='skill_calibrate'?'review':t.name==='skill_phase_target'?'conditional':'write'}));
}
/** Shared, immediately persisted panel. It patches only the changed field. */
export function mountModulePermissions(host,advisor,{moduleId=host?.dataset.modulePermissions,showGlobals=true}={}){
 if(!host)return null;
 host.__modulePermissions?.dispose();
 host.classList.add('module-permissions');host.dataset.modulePermissions=moduleId;
 if(!host.ownerDocument.getElementById('module-permissions-style')){const style=host.ownerDocument.createElement('style');style.id='module-permissions-style';style.textContent=css;host.ownerDocument.head.append(style);}
 let disposed=false,busy=false,message='',failed=false,signature='';
 const configSignature=()=>{const c=advisor.getData?.()?.config||{};return JSON.stringify([advisor.isInstalled?.(),c.permissions?.plugins,c.capabilities,c.libraryPermissionsVersion,c.autonomy?.enabled,c.autonomy?.capabilities]);};
 const expanded=new Set();
 function render(){
  if(disposed)return;signature=configSignature();const focus=host.contains(host.ownerDocument.activeElement)?host.ownerDocument.activeElement?.dataset.mpKey:null;
  const c=advisor.getData?.()?.config||{},available=advisor.isInstalled?.()===true,global=c.permissions?.plugins===true,auto=c.autonomy?.enabled===true;
  const tools=toolsFor(advisor,moduleId),allowed=t=>t.name.startsWith('library_')?libraryCapabilityAllowed({...c,permissions:{...c.permissions,plugins:true}},t.name):c.capabilities?.includes(t.name);
  const check=(key,label,value,disabled,extra='')=>`<label class="mp-check ${extra}"><input type="checkbox" data-mp-key="${escape(key)}" ${value?'checked':''} ${disabled||busy?'disabled':''}><span>${escape(label)}</span></label>`;
  host.innerHTML=`<h3>${experienceIcon('shield')}${titles[moduleId]||'模块'} · AI 权限</h3>${!available?'<p>启用 AI 顾问后可配置这些权限。</p>':''}${showGlobals?`<div class="mp-globals">${check('global-plugins','全局 · 允许访问插件资料',global,!available)}${check('global-autonomy','全局 · 允许自主观察',auto,!available)}</div>`:''}<details data-mp-group="capabilities" ${expanded.has('capabilities')?'open':''}><summary>本模块的读取与操作</summary>${tools.map(t=>`<div class="mp-row"><div>${check('cap:'+t.name,t.label,allowed(t),!available||!global)}<span class="mp-kind">${({read:'读取',review:'修改建议 · 需要确认',conditional:'有学习积累时需要确认',write:moduleId==='knowledge-base'?'按指令执行 · 不删除磁盘原件':'修改建议 · 默认需要确认'})[t.kind]}</span></div>${['write','conditional'].includes(t.kind)?check('auto:'+t.name,'自主执行',allowed(t)&&auto&&(c.autonomy?.capabilities||[]).includes(t.name),!available||!global||!auto||!allowed(t),'mp-auto'):''}</div>`).join('')}</details><p>${moduleId==='knowledge-base'?'内容与排版建议需审阅后保存；外部原文件删除始终由你确认。':'校准始终需要确认；已有学习积累时，阶段目标修改也需要确认。'}</p><p data-mp-status role="status" data-error="${failed}">${escape(message)}</p>`;
  for(const group of host.querySelectorAll('[data-mp-group]'))group.ontoggle=()=>{group.open?expanded.add(group.dataset.mpGroup):expanded.delete(group.dataset.mpGroup);};
  for(const input of host.querySelectorAll('[data-mp-key]'))input.onchange=async()=>{
   const key=input.dataset.mpKey,value=input.checked;busy=true;message='正在保存…';failed=false;render();
   try{const result=await advisor.updateConfig(config=>{
    if(key==='global-plugins'){config.permissions||={};config.permissions.plugins=value;}
    else if(key==='global-autonomy'){config.autonomy||={capabilities:[]};config.autonomy.enabled=value;}
    else setModuleCapability(config,key.slice(key.indexOf(':')+1),value,{autonomous:key.startsWith('auto:')});
   });if(result===false)throw Error('保存失败');message='已保存';}
   catch{message='权限未保存，请重试。';failed=true;}
   finally{busy=false;render();host.querySelector(`[data-mp-key="${CSS.escape(key)}"]`)?.focus({preventScroll:true});}
  };
  if(focus)host.querySelector(`[data-mp-key="${CSS.escape(focus)}"]`)?.focus({preventScroll:true});
 }
 const stateChanged=()=>{if(host.isConnected&&!busy&&configSignature()!==signature)render();};
 const unsubscribe=advisor.subscribe?.(stateChanged)||(()=>{});
 globalThis.addEventListener?.('mindstellar-state-changed',stateChanged);
 const controller={render,dispose(){disposed=true;unsubscribe();globalThis.removeEventListener?.('mindstellar-state-changed',stateChanged);if(host.__modulePermissions===controller)delete host.__modulePermissions;}};
 host.__modulePermissions=controller;render();return controller;
}
export function initializeModulePermissions(advisor){
 const mounted=new Map();
 const mount=(root=document)=>{
  for(const [host,controller]of mounted)if(!host.isConnected){controller.dispose();mounted.delete(host);}
  for(const host of root.querySelectorAll('[data-module-permissions]'))if(!host.__modulePermissions)mounted.set(host,mountModulePermissions(host,advisor));
 };
 const changed=()=>{for(const controller of mounted.values())controller.dispose();mounted.clear();mount();};
 globalThis.addEventListener('mindstellar-plugins-changed',changed);
 return {mount,dispose(){globalThis.removeEventListener('mindstellar-plugins-changed',changed);for(const c of mounted.values())c.dispose();mounted.clear();}};
}
