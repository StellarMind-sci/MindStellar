const effects=new WeakMap();
const disclosures=new WeakMap();
const detailsStates=new WeakMap();
export function toggleDetailsWithMotion(details){
 const previous=detailsStates.get(details),open=!(previous?.open??details.open),from=details.getBoundingClientRect().height;
 previous?.effect?.cancel();
 const state={open,effect:null};detailsStates.set(details,state);
 details.open=true;
 const end=open?details.getBoundingClientRect().height:details.querySelector(':scope > summary').getBoundingClientRect().height;
 if(!open&&details.contains(details.ownerDocument.activeElement))details.querySelector('summary').focus();
 state.effect=transition(details,[{height:from+'px',overflow:'clip'},{height:end+'px',overflow:'clip'}],230);
 const finish=()=>{if(detailsStates.get(details)===state){details.open=open;detailsStates.delete(details);}};
 if(state.effect)state.effect.finished.then(finish).catch(()=>{});else finish();
}
/** Animate measured expansion; hidden is set only after the closing frame. */
export function setDisclosureOpen(element,open,{animate=true}={}){
 if(!element)return;
 const previous=disclosures.get(element);
 if(previous?.open===open)return;
 const from=element.hidden?0:element.getBoundingClientRect().height;
 previous?.effect?.cancel();
 const state={open,effect:null};disclosures.set(element,state);
 element.inert=!open;element.setAttribute('aria-hidden',String(!open));
 element.hidden=false;
 const height=element.scrollHeight;
 if(!animate||reducedInteractionMotion(element.ownerDocument)||!element.animate){element.hidden=!open;return;}
 const effect=element.animate([{height:from+'px',opacity:from?1:0,overflow:'clip'},{height:(open?height:0)+'px',opacity:open?1:0,overflow:'clip'}],{duration:230,easing:'cubic-bezier(.2,.8,.2,1)'});
 state.effect=effect;
 const win=element.ownerDocument.defaultView,media=win.matchMedia('(prefers-reduced-motion: reduce)'),changed=()=>{if(reducedInteractionMotion(element.ownerDocument))effect.finish();};
 media.addEventListener('change',changed);win.addEventListener('mindstellar:appearance-applied',changed);
 effect.finished.then(()=>{if(disclosures.get(element)===state){element.hidden=!open;state.effect=null;}}).catch(()=>{}).finally(()=>{media.removeEventListener('change',changed);win.removeEventListener('mindstellar:appearance-applied',changed);});
}
export function reducedInteractionMotion(doc=document){return doc.documentElement.dataset.appearanceMotion==='reduced'||doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;}
function transition(element,frames,duration){
 effects.get(element)?.cancel();
 if(reducedInteractionMotion(element.ownerDocument)||!element.animate)return null;
 const effect=element.animate(frames,{duration,easing:'cubic-bezier(.2,.8,.2,1)'});effects.set(element,effect);
 const win=element.ownerDocument.defaultView,media=win.matchMedia('(prefers-reduced-motion: reduce)'),changed=()=>{if(reducedInteractionMotion(element.ownerDocument))effect.finish();};media.addEventListener('change',changed);win.addEventListener('mindstellar:appearance-applied',changed);
 effect.finished.catch(()=>{}).finally(()=>{media.removeEventListener('change',changed);win.removeEventListener('mindstellar:appearance-applied',changed);if(effects.get(element)===effect)effects.delete(element);});return effect;
}
/** Capture before a synchronous keyed render; unchanged rows do not re-enter. */
export function captureListMotion(container,selector,key){
 if(!container?.isConnected||reducedInteractionMotion(container.ownerDocument))return ()=>{};
 const before=new Map([...container.querySelectorAll(selector)].map(el=>[el.getAttribute(key),el.getBoundingClientRect()]));
 if(!before.size)return ()=>{};
 return ()=>{for(const el of container.querySelectorAll(selector)){
  const rect=el.getBoundingClientRect(),prior=before.get(el.getAttribute(key));if(!rect.width||!rect.height)continue;
  if(!prior){transition(el,[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],170);continue;}
  const dx=prior.left-rect.left,dy=prior.top-rect.top;
  if(Math.abs(dx)+Math.abs(dy)>.5)transition(el,[{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],170);
 }};
}
/** Release native modal focus immediately; keep only an inert exit frame briefly. */
export function dismissInteractionLayer(element){
 if(!element)return;
 if(element.dataset.motionExit!==undefined)return;
 const rect=element.getBoundingClientRect(),doc=element.ownerDocument;
 element.dataset.motionExit='';
 if(element.open&&element.localName==='dialog')element.close();
 if(!element.isConnected||reducedInteractionMotion(doc)||!rect.width||!rect.height){element.remove();return;}
 element.inert=true;element.setAttribute('aria-hidden','true');
 Object.assign(element.style,{display:'block',position:'fixed',margin:'0',inset:'auto',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',boxSizing:'border-box',pointerEvents:'none',zIndex:'10000'});
 const effect=transition(element,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(4px)'}],140);
 if(effect)effect.finished.catch(()=>{}).finally(()=>element.remove());else element.remove();
}
