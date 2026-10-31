import {experienceIcon,escapeExperience as esc} from './experience-ui.mjs';
import {evaluateNode} from './skill-tree-domain.mjs';

/** Rendering owns only a transient viewport; all structure writes return to the service. */
export function createSkillTreeGraph(host,{onSelect,onMove,onConnect,onViewport,onError}) {
 let data,edit=false,selected,viewport={x:40,y:40,zoom:1},drag,linkFrom;
 const position=n=>({x:n.position?.x??80,y:n.position?.y??80});
 function activeNodes(){return data.nodes.filter(n=>!n.archived&&n.treeId===data.activeTreeId&&!data.domains.find(d=>d.id===n.domainId)?.archived);}
 const fontScale=()=>parseFloat(getComputedStyle(host).fontSize)/14||1;
 const effectiveZoom=()=>viewport.zoom*fontScale();
 function transform(){host.querySelector('.skill-plane').style.transform=`translate(${viewport.x}px,${viewport.y}px) scale(${effectiveZoom()})`;host.dataset.zoom=viewport.zoom.toFixed(2);}
 function render(next,{editing=false,selectedNodeId}={}){
 const focusedNode=host.contains(document.activeElement)?document.activeElement.dataset.skillNode:null;
 const focusedConnector=host.contains(document.activeElement)?document.activeElement.dataset.connect:null;
 data=next;edit=editing;selected=selectedNodeId;
 const nodes=activeNodes();const route=data.routes.find(r=>r.id===data.viewState.currentRouteId&&!r.archived)?.nodeIds||[];
 const edges=nodes.flatMap(n=>(n.prerequisites||[]).map(p=>{const parent=nodes.find(x=>x.id===p.nodeId);if(!parent)return '';const a=position(parent),b=position(n);return `<path class="${selected===n.id||selected===parent.id?'selected':''}" d="M${a.x+105} ${a.y+40} L${b.x+105} ${b.y+40}"/>`;})).join('');
 host.innerHTML=`<div class="skill-plane"><svg class="skill-edges" aria-hidden="true">${edges}</svg>${data.domains.filter(d=>d.treeId===data.activeTreeId&&!d.archived).map(d=>`<span class="skill-domain" style="left:${d.position?.x??20}px;top:${d.position?.y??10}px">${esc(d.title||d.name)}</span>`).join('')}${nodes.map(n=>{const e=evaluateNode(data,n.id),p=position(n),status=e.progress>=100?'完成':e.canLearn?(e.progress>0?'学习中':'可学'):'锁定';return `<div class="skill-node-wrap" style="left:${p.x}px;top:${p.y}px" data-node-wrap="${esc(n.id)}"><button class="skill-node ${e.canLearn?'':'locked'} ${selected===n.id?'selected':''} ${route.includes(n.id)?'in-route':''}" data-skill-node="${esc(n.id)}" aria-label="${esc(n.title||n.name)}，${status}，${Math.round(e.progress)}%"><strong>${esc(n.title||n.name)}</strong><small>${status} · ${e.phase.targetMinutes?Math.round(e.progress)+'%':'待设目标'}</small><span class="skill-progress"><i style="width:${e.progress}%"></i></span></button>${edit?`<button class="skill-connect" data-connect="${esc(n.id)}" aria-label="从${esc(n.title||n.name)}连接前置" title="选择起点，再选择后继能力"><svg class="experience-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="4" cy="6" r="2"/><circle cx="20" cy="18" r="2"/><path d="M6 6h5v12h7m-4-4 4 4-4 4"/></svg></button>`:''}</div>`;}).join('')}</div>`;
 transform();
 host.querySelectorAll('[data-skill-node]').forEach(button=>{
 button.onclick=()=>{if(drag?.moved)return;if(linkFrom){const source=linkFrom;linkFrom=null;onConnect(source,button.dataset.skillNode);return;}onSelect(button.dataset.skillNode);};
 button.onkeydown=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();button.click();return;}if(!edit||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const n=nodes.find(n=>n.id===button.dataset.skillNode),p=position(n),step=event.shiftKey?50:10;p.x+=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0;p.y+=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;onMove(n.id,p);};
 });
 host.querySelectorAll('[data-connect]').forEach(b=>b.onclick=()=>{linkFrom=b.dataset.connect;b.setAttribute('aria-pressed','true');});
 if(focusedNode)host.querySelector(`[data-skill-node="${CSS.escape(focusedNode)}"]`)?.focus({preventScroll:true});
 else if(focusedConnector)host.querySelector(`[data-connect="${CSS.escape(focusedConnector)}"]`)?.focus({preventScroll:true});
 }
 host.onpointerdown=e=>{if(e.target.closest('[data-connect]'))return;const n=e.target.closest('[data-node-wrap]');if(n&&!edit)return;drag={id:n?.dataset.nodeWrap,startX:e.clientX,startY:e.clientY,base:n?position(data.nodes.find(x=>x.id===n.dataset.nodeWrap)):{...viewport},moved:false};host.setPointerCapture(e.pointerId);};
 host.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;if(Math.abs(dx)+Math.abs(dy)<4)return;drag.moved=true;if(drag.id){const wrap=[...host.querySelectorAll('[data-node-wrap]')].find(x=>x.dataset.nodeWrap===drag.id);wrap.style.left=drag.base.x+dx/effectiveZoom()+'px';wrap.style.top=drag.base.y+dy/effectiveZoom()+'px';}else{viewport.x=drag.base.x+dx;viewport.y=drag.base.y+dy;transform();}};
 host.onpointerup=e=>{if(!drag)return;const done=drag;drag=null;if(done.moved&&done.id){onMove(done.id,{x:Math.round(done.base.x+(e.clientX-done.startX)/effectiveZoom()),y:Math.round(done.base.y+(e.clientY-done.startY)/effectiveZoom())});}else if(done.moved)onViewport?.({...viewport});else if(done.id){if(linkFrom){const from=linkFrom;linkFrom=null;onConnect(from,done.id);}else onSelect(done.id);}};
 host.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.9:1.1);};
 function zoom(factor){const previous=viewport.zoom;viewport.zoom=Math.min(2,Math.max(.15,previous*factor));const c={x:host.clientWidth/2,y:host.clientHeight/2};viewport.x=c.x-(c.x-viewport.x)*viewport.zoom/previous;viewport.y=c.y-(c.y-viewport.y)*viewport.zoom/previous;transform();onViewport?.({...viewport});}
 function center(id){const node=activeNodes().find(n=>n.id===id);if(!node){fit();return;}const p=position(node);viewport={x:host.clientWidth/2-(p.x+105)*fontScale(),y:host.clientHeight/2-(p.y+40)*fontScale(),zoom:1};host.dataset.currentNode=id;transform();}
 function fit(){const nodes=activeNodes();if(!nodes.length)return;const ps=nodes.map(position),minX=Math.min(...ps.map(p=>p.x))-25,minY=Math.min(...ps.map(p=>p.y))-25,maxX=Math.max(...ps.map(p=>p.x))+240,maxY=Math.max(...ps.map(p=>p.y))+120;const scale=fontScale(),z=Math.min(1,host.clientWidth/((maxX-minX)*scale),host.clientHeight/((maxY-minY)*scale));viewport={x:(host.clientWidth-(maxX-minX)*z*scale)/2-minX*z*scale,y:(host.clientHeight-(maxY-minY)*z*scale)/2-minY*z*scale,zoom:z};transform();}
 const resize=new ResizeObserver(()=>{if(!data)return;if(host.dataset.currentNode)center(host.dataset.currentNode);else fit();});resize.observe(host);
 let previousFontScale=fontScale();
 const appearance=new MutationObserver(()=>{const current=fontScale();if(!data||current===previousFontScale)return;previousFontScale=current;if(host.dataset.currentNode)center(host.dataset.currentNode);else fit();});appearance.observe(document.documentElement,{attributes:true,attributeFilter:['style','class']});
 return {render,center,fit,zoom,destroy(){resize.disconnect();appearance.disconnect();host.onpointerdown=host.onpointermove=host.onpointerup=host.onwheel=null;host.replaceChildren();}};
}
