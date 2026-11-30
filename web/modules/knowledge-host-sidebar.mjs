// The existing knowledge document owns its sidebar, file tree and editor together.
// The shell gives this document the full viewport while it is the active page.
export function initializeKnowledgeHostSidebar({doc = document, win = window} = {}) {
 const app=doc.querySelector('#app'),side=doc.querySelector('#sidebar'),main=doc.querySelector('.main'),scrim=doc.querySelector('#scrim');
 const host=()=>win.frameElement?.mindstellarKnowledgeHost;
 const media=win.matchMedia('(max-width: 720px)');
 let priorFocus=null,opened=false;
 const style=doc.createElement('style');
 style.textContent=`
 .side-title{gap:4px;padding:0 0 14px}.side-title-label{flex:1;font-size:1em;font-weight:600;overflow:hidden;text-overflow:ellipsis}
 .side-title .icon-btn{width:40px;height:40px;color:var(--text)}
 .side-tabs{gap:2px;margin:0 0 12px}.side-tabs>button,.side-tab-actions .icon-btn{min-width:36px;min-height:40px;padding:6px}
 .side-tab-actions{gap:0}.sidebar .side-scroll{overflow-x:hidden}.sidebar .knowledge-file-tree{font-size:.92em}.sidebar .kft-name{font-size:1em}.sidebar .outline-item{font-size:.92em}
 .app{grid-template-columns:clamp(228px,var(--sidebar-width,246px),480px) minmax(0,1fr)}
 .app.side-hidden{grid-template-columns:minmax(0,1fr)!important}
 body.knowledge-hosted .app{padding:0}body.knowledge-hosted .main{border:0;border-radius:0;box-shadow:none}
 body.knowledge-hosted .sidebar{border-right:1px solid var(--line);background:var(--side)}
 @media(max-width:720px){.app,.app.side-hidden{display:flex}.sidebar{position:fixed;inset:0 auto 0 0;width:min(320px,90vw);padding:14px 12px 0;z-index:31}
 .side-title .icon-btn,.side-tabs>button,.side-tab-actions .icon-btn,.side-bottom .icon-btn{min-width:44px;min-height:44px}
 .app.mobile-side .sidebar{display:flex}.app:not(.mobile-side) .sidebar{display:none}.sidebar .kft-row{min-height:44px}.sidebar .kft-actions button{min-height:40px}
 .side-title-label{font-size:1em}.sidebar .outline-item{font-size:1em}.sidebar .drop-hint{font-size:.9em}}
 @media(prefers-reduced-motion:reduce){.sidebar{animation:none;transition:none}}
 `;
 doc.head.append(style);
 if(host())doc.body.classList.add('knowledge-hosted');
 function sync(){
  const visible=!media.matches?!app.classList.contains('side-hidden'):opened;
  side.inert=!visible;main.inert=media.matches&&opened;
  scrim.hidden=!(media.matches&&opened);
  if(media.matches&&opened)side.setAttribute('aria-modal','true');else side.removeAttribute('aria-modal');
  if(media.matches&&opened)side.setAttribute('role','dialog');else side.removeAttribute('role');
  for(const button of doc.querySelectorAll('[data-action=sidebar]')){
   button.setAttribute('aria-controls','sidebar');button.setAttribute('aria-expanded',String(visible));
   if(button!==scrim){const label=visible?'收起侧栏':'展开侧栏';button.title=label;button.setAttribute('aria-label',label);}
  }
 }
 function open(){
  app.classList.remove('side-hidden');
  if(media.matches){if(!opened)priorFocus=doc.activeElement;opened=true;app.classList.add('mobile-side');}
  sync();if(media.matches)side.querySelector('[data-action=sidebar]')?.focus();
 }
 function close({restoreFocus=true}={}){
  const wasOpened=opened;opened=false;app.classList.remove('mobile-side');sync();
  if(wasOpened&&restoreFocus){const target=priorFocus?.isConnected&&priorFocus!==doc.body&&!side.contains(priorFocus)?priorFocus:doc.querySelector('.document-bar [data-action=sidebar]');target?.focus();}priorFocus=null;
 }
 function toggle(){if(media.matches){if(opened)close();else open();}else{app.classList.toggle('side-hidden');sync();if(side.inert)doc.querySelector('.document-bar [data-action=sidebar]')?.focus();}}
 function keydown(event){
  if(!opened||event.defaultPrevented)return;
  if([...doc.querySelectorAll('dialog[open],.kft-menu,.knowledge-floating-menu')].some(node=>node.getClientRects().length))return;
  if(event.key==='Escape'){event.preventDefault();close();return;}
  if(event.key!=='Tab')return;
  const controls=[...side.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])')].filter(node=>node.getClientRects().length);
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey&&doc.activeElement===first){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&doc.activeElement===last){event.preventDefault();first?.focus();}
 }
 const resize=()=>{close({restoreFocus:false});sync();};
 const visibility=event=>{if(event.detail?.visible===false)close({restoreFocus:false});};
 doc.addEventListener('keydown',keydown);media.addEventListener('change',resize);win.addEventListener('knowledge-host-visibility',visibility);sync();
 return {open,close,toggle,
  async back(){const bridge=host();if(bridge){if(await bridge.back()!==false)close({restoreFocus:false});}else win.location.href='./';},
  async settings(){const bridge=host();if(bridge){if(await bridge.settings()!==false)close({restoreFocus:false});}else win.location.href='./#knowledge-settings';},
  dispose(){doc.removeEventListener('keydown',keydown);media.removeEventListener('change',resize);win.removeEventListener('knowledge-host-visibility',visibility);close({restoreFocus:false});style.remove();}
 };
}
