// Layout is a view projection: it never changes skill identities, prerequisites or growth.
export const SKILL_NODE_WIDTH=210;
export const SKILL_NODE_HEIGHT=140;
export function skillViewKey(data){
 const route=data.routes.find(r=>r.id===data.viewState.currentRouteId&&r.treeId===data.activeTreeId&&!r.archived);
 if(route)return 'route:'+route.id;
 const domain=data.domains.find(d=>d.id===data.viewState.currentDomainId&&d.treeId===data.activeTreeId&&!d.archived);
 return domain?'domain:'+domain.id:'tree:'+data.activeTreeId;
}
export function visibleSkillNodes(data){
 const nodes=data.nodes.filter(n=>n.treeId===data.activeTreeId&&!n.archived&&!data.domains.find(d=>d.id===n.domainId)?.archived);
 const key=skillViewKey(data),type=key.slice(0,key.indexOf(':')),id=key.slice(key.indexOf(':')+1);
 if(type==='tree')return nodes;
 const route=type==='route'?data.routes.find(r=>r.id===id):null;
 const ids=new Set(type==='route'?route.nodeIds:nodes.filter(n=>n.domainId===id).map(n=>n.id)),byId=new Map(nodes.map(n=>[n.id,n])),pending=[...ids];
 while(pending.length){const n=byId.get(pending.pop());for(const p of n?.prerequisites||[])if(byId.has(p.nodeId)&&!ids.has(p.nodeId)){ids.add(p.nodeId);pending.push(p.nodeId);}}
 return nodes.filter(n=>ids.has(n.id));
}
export function layoutSkillGraph(nodes,domains=[]){
 const sorted=[...nodes].sort((a,b)=>a.id.localeCompare(b.id)),byId=new Map(sorted.map(n=>[n.id,n]));
 const parents=new Map(sorted.map(n=>[n.id,(n.prerequisites||[]).filter(p=>byId.has(p.nodeId)).map(p=>p.nodeId)]));
 const ranks=new Map(),remaining=new Set(sorted.map(n=>n.id));
 while(remaining.size){let progress=false;for(const id of [...remaining]){const ps=parents.get(id);if(ps.every(p=>ranks.has(p))){ranks.set(id,ps.length?1+Math.max(...ps.map(p=>ranks.get(p))):0);remaining.delete(id);progress=true;}}if(!progress)throw new Error('前置关系形成环路，无法整理');}
 const layers=[];for(const n of sorted)(layers[ranks.get(n.id)]??=[]).push(n);
 const domainOrder=new Map([...domains].sort((a,b)=>a.id.localeCompare(b.id)).map((d,i)=>[d.id,i]));
 const positions={};let row=0;
 for(let rank=0;rank<layers.length;rank++){
  const layer=layers[rank];
  const center=n=>{const ps=parents.get(n.id);return ps.length?ps.reduce((s,p)=>s+positions[p].x,0)/ps.length:0;};
  layer.sort((a,b)=>center(a)-center(b)||(domainOrder.get(a.domainId)??999)-(domainOrder.get(b.domainId)??999)||a.id.localeCompare(b.id));
  layer.forEach((n,i)=>positions[n.id]={x:40+(i%4)*270,y:65+(row+Math.floor(i/4))*220});
  row+=Math.ceil(layer.length/4);
 }
 const domainPositions={};for(const d of domains){const ps=nodes.filter(n=>n.domainId===d.id).map(n=>positions[n.id]);if(ps.length)domainPositions[d.id]={x:Math.min(...ps.map(p=>p.x)),y:Math.min(...ps.map(p=>p.y))-40};}
 return {positions,domains:domainPositions};
}
export function readSkillLayout(data){
 const nodes=visibleSkillNodes(data),auto=layoutSkillGraph(nodes,data.domains),saved=data.viewState.layouts?.[skillViewKey(data)],positions={};
 for(const n of nodes)if(saved?.[n.id])positions[n.id]={...saved[n.id]};
 for(const n of nodes)if(!positions[n.id]){
  const p={...auto.positions[n.id]};let attempts=0;
  while(Object.values(positions).some(q=>Math.abs(p.x-q.x)<240&&Math.abs(p.y-q.y)<180)&&attempts++<=nodes.length*4){p.x+=270;if(p.x>850){p.x=40;p.y+=220;}}
  positions[n.id]=p;
 }
 return {...auto,positions};
}

