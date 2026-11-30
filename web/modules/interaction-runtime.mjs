import {experienceIcon} from './experience-ui.mjs';
import {captureListMotion,toggleDetailsWithMotion} from './interaction-motion.mjs';

const css=`:root{--motion-quick:110ms;--motion-control:170ms;--motion-panel:230ms;--motion-ease:cubic-bezier(.2,.8,.2,1);--motion-distance:8px}
:where(button,[role=button],a,summary,input,select,textarea):focus-visible{outline:2px solid var(--accent-ink);outline-offset:3px}
:where(button,[role=button]){transition:color var(--motion-quick) var(--motion-ease),background-color var(--motion-control) var(--motion-ease),border-color var(--motion-control) var(--motion-ease),box-shadow var(--motion-control) var(--motion-ease),transform var(--motion-quick) var(--motion-ease)}
:where(button,[role=button]):not(:disabled):active{transform:translateY(1px) scale(.985)}
:where(button,[role=button])[aria-busy=true]{cursor:progress;opacity:.65}
:where(button,input,select,textarea):disabled{cursor:not-allowed;opacity:.55}
:where([aria-selected=true],[aria-pressed=true]){font-weight:600}
:where(button) svg{flex-shrink:0;vertical-align:middle}
.modal-backdrop{animation:none!important}.modal-backdrop[data-motion-closing]{display:flex;pointer-events:none}.modal-backdrop .modal{overscroll-behavior:contain}
body[data-modal-lock]{overflow:hidden}
dialog{opacity:0;transform:translateY(var(--motion-distance));transition:opacity var(--motion-panel) var(--motion-ease),transform var(--motion-panel) var(--motion-ease),display var(--motion-panel) allow-discrete,overlay var(--motion-panel) allow-discrete}dialog[open]{opacity:1;transform:translateY(0)}dialog::backdrop{background:rgb(10 15 20 / .4);opacity:0;transition:opacity var(--motion-panel),display var(--motion-panel) allow-discrete,overlay var(--motion-panel) allow-discrete}dialog[open]::backdrop{opacity:1}
@starting-style{dialog[open]{opacity:0;transform:translateY(var(--motion-distance))}dialog[open]::backdrop{opacity:0}}
details::details-content{opacity:0;transition:opacity var(--motion-control),content-visibility var(--motion-control) allow-discrete}details[open]::details-content{opacity:1}
@media(hover:hover){:where(button,[role=button]):not(:disabled):hover{filter:brightness(.97)}:where(input,select,textarea):not(:disabled):hover{border-color:var(--accent-ink)}}
:where(input,select,textarea,summary){transition:border-color var(--motion-control),background-color var(--motion-control),box-shadow var(--motion-control)}
:where(button,[role=button]){transition-property:color,background-color,border-color,box-shadow,transform,filter}
:root[data-appearance-motion=reduced]{--motion-quick:0ms;--motion-control:0ms;--motion-panel:0ms;--motion-distance:0px}
.km-menu,[role=menu]{transition:opacity var(--motion-control),transform var(--motion-control),display var(--motion-control) allow-discrete;opacity:1;transform:translateY(0)}.km-menu[hidden],[role=menu][hidden]{opacity:0;transform:translateY(-4px)}
@starting-style{.km-menu:not([hidden]),[role=menu]:not([hidden]){opacity:0;transform:translateY(-4px)}}
@media(prefers-reduced-motion:reduce){:root{--motion-quick:0ms;--motion-control:0ms;--motion-panel:0ms;--motion-distance:0px}:where(button,[role=button]):active{transform:none}*,*::before,*::after{scroll-behavior:auto!important;transition-duration:0ms!important;animation-duration:0ms!important}}
`;

/** One delegated interaction lifecycle for the shell and mounted official tools. */
export function initializeInteractionRuntime(doc=document){
 if(doc.__mindstellarInteractions)return doc.__mindstellarInteractions;
 const win=doc.defaultView,media=win.matchMedia('(prefers-reduced-motion: reduce)'),states=new Map(),animations=new Map();
 const style=doc.createElement('style');style.id='mindstellar-interactions';style.textContent=css;doc.head.append(style);
 const reduced=()=>media.matches||doc.documentElement.dataset.appearanceMotion==='reduced';
 const disclosureClick=event=>{const summary=event.target.closest?.('summary');if(!summary||summary.parentElement?.localName!=='details'||event.target.closest('button,a,input,select'))return;event.preventDefault();toggleDetailsWithMotion(summary.parentElement);};
 doc.addEventListener('click',disclosureClick);
 function animate(element,frames,duration=170){
  animations.get(element)?.cancel();animations.delete(element);
  if(reduced()||!element?.animate)return null;
  const animation=element.animate(frames,{duration,easing:'cubic-bezier(.2,.8,.2,1)'});animations.set(element,animation);
  animation.finished.catch(()=>{}).finally(()=>{if(animations.get(element)===animation)animations.delete(element);});return animation;
 }
 const focusable=host=>[...host.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(el=>!el.closest('[hidden]')&&el.getClientRects().length);
 const openModals=()=>[...states.entries()].filter(([el,s])=>el.isConnected&&s.open).map(([el])=>el);
 function syncModal(el){
  const open=el.classList.contains('open');let previous=states.get(el);
  if(previous?.open===open)return;
  if(!previous){previous={open:false,focus:null,closing:null};states.set(el,previous);if(!open)return;}
  previous.closing?.cancel();previous.closing=null;el.removeAttribute('data-motion-closing');
  const panel=el.querySelector('.modal')||el;
  if(open){
   previous.focus=doc.activeElement;previous.open=true;el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
   const heading=panel.querySelector('h2,h3');if(heading){heading.id||=(el.id||'modal')+'-heading';el.setAttribute('aria-labelledby',heading.id);}
   animate(panel,[{opacity:0,transform:'translateY(8px) scale(.99)'},{opacity:1,transform:'translateY(0) scale(1)'}],230);
   queueMicrotask(()=>{if(el.classList.contains('open'))(focusable(panel)[0]||panel).focus({preventScroll:true});});
  }else{
   previous.open=false;el.removeAttribute('aria-modal');
   if(!reduced()){el.dataset.motionClosing='';const animation=animate(panel,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(6px)'}],150);previous.closing=animation;animation?.finished.catch(()=>{}).finally(()=>{if(previous.closing===animation&&!previous.open)el.removeAttribute('data-motion-closing');});}
   previous.focus?.isConnected&&previous.focus.focus?.({preventScroll:true});
  }
  doc.body.toggleAttribute('data-modal-lock',openModals().length>0);
 }
 function decorate(root){
  if(root.nodeType!==1)return;
  for(const el of [root,...root.querySelectorAll('.modal-backdrop')])if(el.matches('.modal-backdrop'))syncModal(el);
  // Replace legacy glyph-only actions without changing their handlers or labels.
  for(const button of [root,...root.querySelectorAll('button')])if(button.matches('button')&&!button.querySelector('svg,img')&&!button.children.length){
   const text=button.textContent.trim(),names={'×':['close','关闭'],'✕':['close','关闭'],'+':['plus','添加'],'✎':['edit','编辑'],'⋯':['more','更多操作']};
   if(names[text]){const [icon,label]=/delete|remove/i.test(button.getAttribute('onclick')||'')?['trash','删除']:names[text];button.innerHTML=experienceIcon(icon);button.setAttribute('aria-label',button.getAttribute('aria-label')||button.title||label);button.title||=label;}
   else{const label=text.replace(/^(?:💾|🗑️?|✏️?|🔄|⚙️?)\s*/u,'');const action=/^保存/.test(label)?'save':/^(取消|关闭)$/.test(label)?'close':/^(删除|移除)/.test(label)?'trash':/^编辑/.test(label)?'edit':/^刷新/.test(label)?'refresh':null;if(action){button.textContent=label;button.insertAdjacentHTML('afterbegin',experienceIcon(action));button.title||=label;}}
  }
 }
 decorate(doc.body);
 const observer=new MutationObserver(records=>{
  for(const record of records){const el=record.target;
   if(record.type==='childList'){for(const added of record.addedNodes)decorate(added);continue;}
   if(el.matches('.modal-backdrop'))syncModal(el);
   else if(record.attributeName==='class'&&el.matches('main.page.active,.page.active')&&!String(record.oldValue).split(/\s/).includes('active'))animate(el,[{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],200);
   else if(record.attributeName==='hidden'&&!el.hidden&&el.matches('[data-as-panel],[role=tabpanel]'))animate(el,[{opacity:.5},{opacity:1}],170);
  }
  for(const [el]of states)if(!el.isConnected)states.delete(el);
 });
 observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['class','hidden']});
 const keydown=event=>{
  const modal=openModals().at(-1);if(!modal||doc.querySelector('dialog[open]'))return;
  if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();win.closeModal?.(modal.id);}
  if(event.key==='Tab'){const items=focusable(modal),first=items[0],last=items.at(-1);if(!first){event.preventDefault();return;}if(event.shiftKey&&(doc.activeElement===first||!modal.contains(doc.activeElement))){event.preventDefault();last.focus();}else if(!event.shiftKey&&(doc.activeElement===last||!modal.contains(doc.activeElement))){event.preventDefault();first.focus();}}
 };
 const motionChanged=()=>{if(reduced())for(const a of animations.values())a.cancel();};media.addEventListener('change',motionChanged);win.addEventListener('mindstellar:appearance-applied',motionChanged);doc.addEventListener('keydown',keydown,true);
 const controller={captureListMotion,dispose(){observer.disconnect();media.removeEventListener('change',motionChanged);win.removeEventListener('mindstellar:appearance-applied',motionChanged);doc.removeEventListener('keydown',keydown,true);doc.removeEventListener('click',disclosureClick);for(const a of animations.values())a.cancel();states.clear();style.remove();doc.body.removeAttribute('data-modal-lock');delete doc.__mindstellarInteractions;}};
 doc.__mindstellarInteractions=controller;return controller;
}
