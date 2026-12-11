import {experienceIcon,escapeExperience as esc} from './experience-ui.mjs';
import {evaluateNode} from './skill-tree-domain.mjs';
import {visibleSkillNodes,readSkillLayout,skillViewKey,SKILL_NODE_WIDTH as W,SKILL_NODE_HEIGHT as H} from './skill-tree-layout.mjs';

function edgePath(a,b,obstacles,index,bounds){
 const start={x:a.x+W/2,y:a.y+H},end={x:b.x+W/2,y:b.y};
 const mid=(start.y+end.y)/2;
 const direct=[[start,{x:start.x,y:mid},{x:end.x,y:mid},end]];
 const path=segments=>'M'+start.x+' '+start.y+' '+segments.map(([,c1,c2,p])=>'C'+c1.x+' '+c1.y+','+c2.x+' '+c2.y+','+p.x+' '+p.y).join(' ');
 // Sample the actual cubic geometry, rather than routing a polyline and merely
 // rounding its corners. Clear connections keep the original sketch's S curve.
 const score=segments=>{
  let hits=0;
  for(const [p0,p1,p2,p3]of segments){
   const lowX=Math.min(p0.x,p1.x,p2.x,p3.x),highX=Math.max(p0.x,p1.x,p2.x,p3.x);
   const lowY=Math.min(p0.y,p1.y,p2.y,p3.y),highY=Math.max(p0.y,p1.y,p2.y,p3.y);
   const nearby=obstacles.filter(r=>r.x-8<highX&&r.x+(r.width??W)+8>lowX&&r.y-8<highY&&r.y+(r.height??H)+8>lowY);
   if(!nearby.length)continue;
   for(let i=1;i<80;i++){const t=i/80,u=1-t;
    const x=u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x;
    const y=u*u*u*p0.y+3*u*u*t*p1.y+3*u*t*t*p2.y+t*t*t*p3.y;
    if(nearby.some(r=>x>r.x-8&&x<r.x+(r.width??W)+8&&y>r.y-8&&y<r.y+(r.height??H)+8))hits++;
   }
  }
  return hits;
 };
 let best=direct,bestScore=score(direct);
 if(bestScore===0&&end.y>start.y)return path(direct);
 for(const lane of [a.x-42,a.x+W+42,b.x-42,b.x+W+42,bounds.minX-42-(index%6)*12,bounds.maxX+42+(index%6)*12]){
  let candidate;
  if(end.y>start.y+60){
   const via={x:lane,y:mid};
   candidate=[[start,{x:start.x,y:mid},{x:lane,y:start.y},via],[via,{x:lane,y:end.y},{x:end.x,y:mid},end]];
  }else{
   const top={x:lane,y:start.y+42},bottom={x:lane,y:end.y-42};
   candidate=[[start,{x:start.x,y:start.y+85},{x:lane,y:start.y+85},top],
    [top,{x:lane,y:mid},{x:lane,y:mid},bottom],
    [bottom,{x:lane,y:end.y-85},{x:end.x,y:end.y-85},end]];
  }
  const value=score(candidate);
  if(value<bestScore||end.y<=start.y&&best===direct){best=candidate;bestScore=value;}
  if(value===0)break;
 }
 return path(best);
}
export function createSkillTreeGraph(host,{onSelect,onMove,onConnect,onViewport,onError,onDomain}){
 let data,edit=false,selected,highlight=false,picking=false,checked=new Set(),viewport={x:40,y:40,zoom:1},drag,linkFrom,layout={positions:{}},viewKey,manualViewport=false,suppressClick=false;
 const points=new Map();
 const fontScale=()=>parseFloat(getComputedStyle(host).fontSize)/14||1;
 const effectiveZoom=()=>viewport.zoom*fontScale();
 const activeNodes=()=>visibleSkillNodes(data);
 const position=n=>layout.positions[n.id]||{x:40,y:65};
 const obstacle=n=>{
  const p=position(n);
  if(edit||n.id===selected)return {...p,width:W,height:H};
  const textWidth=[...(n.title||n.name||'')].reduce((sum,c)=>sum+(c.charCodeAt(0)>255?14:8),0);
  const width=Math.max(84,Math.min(W,textWidth+24));
  return {x:p.x+(W-width)/2,y:p.y,width,height:textWidth>186?H:112};
 };
 function bounds(){const ps=Object.values(layout.positions);return ps.length?{minX:Math.min(...ps.map(p=>p.x))-80,minY:Math.min(...ps.map(p=>p.y))-40,maxX:Math.max(...ps.map(p=>p.x))+W+80,maxY:Math.max(...ps.map(p=>p.y))+H+40}:{minX:0,minY:0,maxX:600,maxY:500};}
 function transform(){
  const plane=host.querySelector('.skill-plane');if(!plane)return;
  plane.style.transform=`translate(${viewport.x}px,${viewport.y}px) scale(${effectiveZoom()})`;
  host.dataset.zoom=viewport.zoom.toFixed(2);
  const compact=viewport.zoom<.4&&activeNodes().length>24&&!edit&&!picking&&skillViewKey(data).startsWith('tree:');
  host.classList.toggle('skill-overview-mode',compact);
  const mini=host.querySelector('[data-minimap-view]');
  if(mini){const z=effectiveZoom();mini.setAttribute('x',-viewport.x/z);mini.setAttribute('y',-viewport.y/z);mini.setAttribute('width',host.clientWidth/z);mini.setAttribute('height',host.clientHeight/z);}
 }
 function render(next,{editing=false,selectedNodeId,highlightPath=false,selectedIds}={}){
  // A persisted update invalidates the drag's base coordinates and revision.
  if(drag){for(const pointerId of points.keys())if(host.hasPointerCapture(pointerId))host.releasePointerCapture(pointerId);drag=null;points.clear();}
  const focusedNode=host.contains(document.activeElement)?document.activeElement.dataset.skillNode:null;
  data=next;edit=editing;selected=selectedNodeId;highlight=highlightPath;picking=Array.isArray(selectedIds);checked=new Set(selectedIds||[]);const nextKey=skillViewKey(data);if(viewKey!==nextKey){viewKey=nextKey;manualViewport=false;delete host.dataset.currentNode;}
  layout=readSkillLayout(data);const nodes=activeNodes(),byId=new Map(nodes.map(n=>[n.id,n]));
  const routeNodes=data.routes.find(r=>r.id===data.viewState.currentRouteId&&!r.archived)?.nodeIds||[];
  const target=selected||(highlight?(routeNodes.at(-1)||[...nodes].sort((a,b)=>position(b).y-position(a).y)[0]?.id):null);
  const pathIds=new Set(target?[target]:[]),todo=[...pathIds];
  while(todo.length){for(const p of byId.get(todo.pop())?.prerequisites||[])if(byId.has(p.nodeId)&&!pathIds.has(p.nodeId)){pathIds.add(p.nodeId);todo.push(p.nodeId);}}
  const route=data.routes.find(r=>r.id===data.viewState.currentRouteId&&!r.archived)?.nodeIds||[];
  const box=bounds();let edgeIndex=0;
  const edges=nodes.flatMap(n=>(n.prerequisites||[]).map(rule=>{
   const parent=byId.get(rule.nodeId);if(!parent)return '';
   const a=position(parent),b=position(n),lit=evaluateNode(data,parent.id).progress>=(rule.threshold??100),inPath=pathIds.has(n.id)&&pathIds.has(parent.id);
   return `<path data-edge-from="${esc(parent.id)}" data-edge-to="${esc(n.id)}" class="${lit?'completed':''} ${inPath?'selected':''} ${highlight&&target&&!inPath?'muted':''}" d="${edgePath(a,b,nodes.filter(x=>x.id!==n.id&&x.id!==parent.id).map(obstacle),edgeIndex++,box)}"/>`;
  })).join('');
  host.classList.toggle('skill-editing',edit);
  host.innerHTML=`<div class="skill-plane"><svg class="skill-edges" aria-hidden="true">${edges}</svg>${nodes.map(n=>{
   const e=evaluateNode(data,n.id),p=position(n),status=e.progress>=100?'完成':e.canLearn?(e.progress>0?'学习中':'可学'):'锁定';
   const convergence=n.prerequisites.length>1&&!nodes.some(other=>other.prerequisites.some(r=>r.nodeId===n.id));
   const shape=e.progress>=100?'check':!e.canLearn?'lock':convergence?'award':'book';
   const glyph=shape==='lock'?'<svg class="experience-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></svg>':shape==='award'?'<svg class="experience-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m12 2 3 3 4 1 1 4-1 4-4 2-3 2-3-2-4-2-1-4 1-4 4-1 3-3ZM7 16l-1 6 6-3 6 3-1-6"/></svg>':experienceIcon(shape);
   return `<div class="skill-node-wrap" style="left:${p.x}px;top:${p.y}px" data-node-wrap="${esc(n.id)}"><button class="skill-node ${e.canLearn?'':'locked'} ${e.progress>=100?'completed':''} ${e.progress>0&&e.progress<100?'learning':''} ${convergence?'milestone':''} ${selected===n.id?'selected':''} ${route.includes(n.id)?'in-route':''}" data-skill-node="${esc(n.id)}" title="${esc(n.title||n.name)}" aria-label="${esc(n.title||n.name)}，${status}，${Math.round(e.progress)}%"><span class="skill-medal" style="--skill-progress:${e.progress}%">${glyph}<svg class="skill-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" pathLength="100" stroke-dasharray="${e.progress} 100"/></svg></span><strong>${esc(n.title||n.name)}</strong><small>${status} · ${e.phase.targetMinutes?Math.round(e.progress)+'%':'待设目标'}</small><span class="skill-progress"><i style="width:${e.progress}%"></i></span></button>${edit?`<span class="skill-input-port" aria-hidden="true"></span><button class="skill-connect" data-connect="${esc(n.id)}" aria-label="从${esc(n.title||n.name)}连接前置" title="选择起点，再选择后继能力">${experienceIcon('plus')}</button>`:''}</div>`;
  }).join('')}</div>${!nodes.length?'<p class="skill-graph-empty">这张图还没有能力，进入编排添加。</p>':''}
  <div class="skill-overview"><h3>选择成长分支</h3><div>${[...new Set(nodes.map(n=>n.domainId||''))].map(id=>{
   const group=nodes.filter(n=>(n.domainId||'')===id),domain=data.domains.find(d=>d.id===id),done=group.filter(n=>evaluateNode(data,n.id).progress>=100).length;
   return `<button type="button" data-overview-domain="${esc(id)}" data-first-node="${esc(group[0]?.id)}">${experienceIcon('book')}<strong>${esc(domain?.title||domain?.name||'未分组')}</strong><small>${done} / ${group.length} 已完成</small></button>`;
  }).join('')}</div></div>
  <svg class="skill-minimap" viewBox="${box.minX} ${box.minY} ${box.maxX-box.minX} ${box.maxY-box.minY}" aria-hidden="true">${nodes.map(n=>{const p=position(n);return `<rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" class="${n.id===selected?'selected':''}"/>`;}).join('')}<rect data-minimap-view fill="none"/></svg>`;
  transform();
  host.querySelectorAll('[data-skill-node]').forEach(button=>{
   if(picking){const isChecked=checked.has(button.dataset.skillNode);button.classList.toggle('skill-node-checked',isChecked);button.setAttribute('aria-pressed',String(isChecked));if(isChecked)button.insertAdjacentHTML('beforeend','<span class="skill-selection-check" aria-hidden="true">'+experienceIcon('check')+'</span>');}
   const illuminate=()=>{const ids=new Set([button.dataset.skillNode]),queue=[...ids];while(queue.length)for(const p of byId.get(queue.pop())?.prerequisites||[])if(byId.has(p.nodeId)&&!ids.has(p.nodeId)){ids.add(p.nodeId);queue.push(p.nodeId);}host.querySelectorAll('[data-skill-node]').forEach(n=>n.classList.toggle('prerequisite-pulse',ids.has(n.dataset.skillNode)));host.querySelectorAll('[data-edge-from]').forEach(e=>e.classList.toggle('prerequisite-pulse',ids.has(e.dataset.edgeFrom)&&ids.has(e.dataset.edgeTo)));};
   const clear=()=>host.querySelectorAll('.prerequisite-pulse').forEach(e=>e.classList.remove('prerequisite-pulse'));
   button.onpointerenter=illuminate;button.onpointerleave=()=>{clear();host.querySelector('[data-skill-node]:focus')?.onfocus?.();};button.onfocus=illuminate;button.onblur=clear;
   button.onclick=event=>{if(suppressClick&&event.detail>0)return;if(linkFrom){const source=linkFrom;linkFrom=null;onConnect(source,button.dataset.skillNode);}else onSelect(button.dataset.skillNode);};
   button.onkeydown=event=>{
    if(['Enter',' '].includes(event.key)){event.preventDefault();button.click();return;}
    if(event.key==='Escape'){linkFrom=null;render(data,{editing:edit,selectedNodeId:selected,highlightPath:highlight});return;}
    if(!edit||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();const p={...position(byId.get(button.dataset.skillNode))},step=event.shiftKey?50:10;
    p.x+=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0;p.y+=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;onMove(button.dataset.skillNode,p);
   };
  });
  host.querySelectorAll('[data-connect]').forEach(b=>b.onclick=()=>{linkFrom=b.dataset.connect;host.querySelectorAll('[data-connect]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
  host.querySelectorAll('[data-overview-domain]').forEach(b=>b.onclick=()=>b.dataset.overviewDomain?onDomain?.(b.dataset.overviewDomain):center(b.dataset.firstNode));
  const mini=host.querySelector('.skill-minimap');mini.onpointerdown=e=>{e.stopPropagation();const rect=mini.getBoundingClientRect(),matrix=mini.getScreenCTM();if(!matrix)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());viewport.x=host.clientWidth/2-p.x*effectiveZoom();viewport.y=host.clientHeight/2-p.y*effectiveZoom();manualViewport=true;transform();};
  if(focusedNode)host.querySelector(`[data-skill-node="${CSS.escape(focusedNode)}"]`)?.focus({preventScroll:true});
 }
 host.onpointerdown=e=>{
  if(e.button!==0||e.target.closest('[data-connect],.skill-overview,.skill-minimap'))return;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.size===2){const [a,b]=[...points.values()];drag={pinch:Math.hypot(a.x-b.x,a.y-b.y),baseZoom:viewport.zoom,base:{...viewport},center:{x:(a.x+b.x)/2-host.getBoundingClientRect().left,y:(a.y+b.y)/2-host.getBoundingClientRect().top}};host.setPointerCapture(e.pointerId);return;}
  const n=e.target.closest('[data-node-wrap]');if(n&&!edit)return;
  drag={id:n?.dataset.nodeWrap,startX:e.clientX,startY:e.clientY,base:n?{...position(data.nodes.find(x=>x.id===n.dataset.nodeWrap))}:{...viewport},moved:false};
  host.setPointerCapture(e.pointerId);
 };
 host.onpointermove=e=>{
  if(points.has(e.pointerId))points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!drag)return;
  if(drag.pinch&&points.size===2){const [a,b]=[...points.values()],z=Math.max(.15,Math.min(2,drag.baseZoom*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,drag.pinch)));viewport.zoom=z;viewport.x=drag.center.x-(drag.center.x-drag.base.x)*z/drag.baseZoom;viewport.y=drag.center.y-(drag.center.y-drag.base.y)*z/drag.baseZoom;manualViewport=true;transform();return;}
  const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;if(Math.abs(dx)+Math.abs(dy)<4)return;
  drag.moved=true;if(drag.id){const wrap=host.querySelector(`[data-node-wrap="${CSS.escape(drag.id)}"]`);wrap.style.left=drag.base.x+dx/effectiveZoom()+'px';wrap.style.top=drag.base.y+dy/effectiveZoom()+'px';
   layout.positions[drag.id]={x:drag.base.x+dx/effectiveZoom(),y:drag.base.y+dy/effectiveZoom()};
   const nodes=activeNodes(),box=bounds();
   host.querySelectorAll('.skill-edges path').forEach((path,index)=>{
    const from=path.dataset.edgeFrom,to=path.dataset.edgeTo;if(from!==drag.id&&to!==drag.id)return;
    path.setAttribute('d',edgePath(layout.positions[from],layout.positions[to],nodes.filter(n=>n.id!==from&&n.id!==to).map(obstacle),index,box));
   });}
  else {viewport.x=drag.base.x+dx;viewport.y=drag.base.y+dy;manualViewport=true;transform();}
 };
 host.onpointerup=e=>{
  points.delete(e.pointerId);if(!drag)return;const done=drag;drag=null;
  if(done.pinch){suppressClick=true;setTimeout(()=>suppressClick=false,0);return;}
  if(done.moved){suppressClick=true;setTimeout(()=>suppressClick=false,0);}
  if(done.moved&&done.id)onMove(done.id,{x:Math.round(done.base.x+(e.clientX-done.startX)/effectiveZoom()),y:Math.round(done.base.y+(e.clientY-done.startY)/effectiveZoom())});
  else if(done.moved)onViewport?.({...viewport});
  else if(done.id){suppressClick=true;setTimeout(()=>suppressClick=false,0);if(linkFrom){const from=linkFrom;linkFrom=null;onConnect(from,done.id);}else onSelect(done.id);}
 };
 host.onpointercancel=e=>{points.delete(e.pointerId);drag=null;if(data)render(data,{editing:edit,selectedNodeId:selected,highlightPath:highlight});};
 host.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.9:1.1);};
 function zoom(factor){const previous=viewport.zoom;viewport.zoom=Math.min(2,Math.max(.15,previous*factor));const c={x:host.clientWidth/2,y:host.clientHeight/2};viewport.x=c.x-(c.x-viewport.x)*viewport.zoom/previous;viewport.y=c.y-(c.y-viewport.y)*viewport.zoom/previous;manualViewport=true;transform();onViewport?.({...viewport});}
 function center(id){const n=activeNodes().find(n=>n.id===id);if(!n){fit();return;}const p=position(n);viewport={x:host.clientWidth/2-(p.x+W/2)*fontScale(),y:host.clientHeight/2-(p.y+H/2)*fontScale(),zoom:1};host.dataset.currentNode=id;manualViewport=false;transform();}
 function fit(){if(!data)return;const b=bounds(),scale=fontScale(),z=Math.min(1,host.clientWidth/((b.maxX-b.minX)*scale),host.clientHeight/((b.maxY-b.minY)*scale));viewport={x:(host.clientWidth-(b.maxX-b.minX)*z*scale)/2-b.minX*z*scale,y:(host.clientHeight-(b.maxY-b.minY)*z*scale)/2-b.minY*z*scale,zoom:z};delete host.dataset.currentNode;manualViewport=false;transform();}
 const resize=new ResizeObserver(()=>{if(!data)return;if(manualViewport){transform();return;}if(host.dataset.currentNode)center(host.dataset.currentNode);else fit();});resize.observe(host);
 let oldScale=fontScale();const appearance=new MutationObserver(()=>{const scale=fontScale();if(!data||scale===oldScale)return;oldScale=scale;if(host.dataset.currentNode)center(host.dataset.currentNode);else fit();});appearance.observe(document.documentElement,{attributes:true,attributeFilter:['style','class']});
 return {render,center,fit,zoom,getViewport:()=>({viewKey,viewport:{...viewport},manualViewport,currentNode:host.dataset.currentNode}),restoreViewport(saved){if(!saved||saved.viewKey!==viewKey)return false;viewport={...saved.viewport};manualViewport=saved.manualViewport;if(saved.currentNode)host.dataset.currentNode=saved.currentNode;transform();return true;},getLayout:()=>structuredClone(layout),getPosition:id=>structuredClone(layout.positions[id]),destroy(){resize.disconnect();appearance.disconnect();host.onpointerdown=host.onpointermove=host.onpointerup=host.onpointercancel=host.onwheel=null;host.replaceChildren();}};
}

