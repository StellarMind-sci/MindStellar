import {BUILTIN_SKILL_TREE_TEMPLATES} from './skill-tree-templates.mjs';
// Read-only projections shared by manual confirmation, Advisor cards and history.
const generatedId=id=>{const m=/^skill-(\d+)-(\d+)$/.exec(id||'');return m?{time:Number(m[1]),sequence:Number(m[2])}:null;};
const sourceLinks=node=>(node.externalLinks||[]).map(link=>typeof link==='string'?link:link.url).sort().join('\n');
const legacyOptionalDefinitions=BUILTIN_SKILL_TREE_TEMPLATES.flatMap(template=>template.domains.map((domain,index)=>({
 title:domain.title+' · 按需选学',index,domainCount:template.domains.length,nodeCount:template.nodes.length,routeCount:template.routes.length,
 nodes:template.nodes.map((node,nodeIndex)=>({node,nodeIndex})).filter(row=>row.node.domainId===domain.id)
})));
/** Recognize the old template mapping batch, not a route name chosen by a user.
 * Legacy imports have no origin field. Require the original generated ID offsets,
 * course links, titles and route order together. Ambiguous or edited rows stay routes.
 * This projection never mutates, archives or removes any stored route.
 */
export function projectSkillNavigation(data,treeId=data.activeTreeId){
 const topics=data.domains.filter(g=>g.treeId===treeId&&!g.archived).map(g=>({...g,optionalRouteIds:[]})),groupedRoutes=[],routes=[];
 for(const route of data.routes.filter(r=>r.treeId===treeId&&!r.archived)){
  const routeId=generatedId(route.id),first=data.nodes.find(n=>n.id===route.nodeIds[0]),topic=topics.find(g=>g.id===first?.domainId),domainId=generatedId(topic?.id);
  const definition=routeId&&domainId&&legacyOptionalDefinitions.find(d=>{
   if(route.title!==d.title||route.nodeIds.length!==d.nodes.length||Math.abs(routeId.time-domainId.time)>1000)return false;
   const base=domainId.sequence-d.index;if(routeId.sequence!==base+d.domainCount+d.nodeCount+d.routeCount+d.index)return false;
   return d.nodes.every(({node,nodeIndex},i)=>{const actual=data.nodes.find(n=>n.id===route.nodeIds[i]),id=generatedId(actual?.id);return actual?.treeId===treeId&&actual?.domainId===topic.id&&actual.title===node.title&&sourceLinks(actual)===sourceLinks(node)&&id?.sequence===base+d.domainCount+nodeIndex&&Math.abs(id.time-domainId.time)<=1000;});
  });
  if(definition){topic.optionalRouteIds.push(route.id);groupedRoutes.push({routeId:route.id,domainId:topic.id});}else routes.push(route);
 }
 return {topics,routes,groupedRoutes};
}
export function phaseSummary(data, phaseId) {
 const phase=data.phases.find(row=>row.id===phaseId);
 if(!phase)return {};
 const sum=(key)=>data[key].filter(row=>row.phaseId===phaseId).reduce((n,row)=>n+row.minutes,0);
 const actualMinutes=sum('allocations'),spMinutes=sum('spContributions'),calibrationMinutes=sum('calibrations');
 return {...phase,actualMinutes,spMinutes,calibrationMinutes,
  progress:phase.targetMinutes>0?Math.max(0,Math.min(100,(actualMinutes+spMinutes+calibrationMinutes)/phase.targetMinutes*100)):0,
  remainingSPMinutes:Math.max(0,phase.targetMinutes*data.settings.spCapPercent/100-spMinutes)};
}
export function phaseImpact(before,after,nodeId,phaseId) {
 const bound=phaseId||before.skillTree.nodes.find(n=>n.id===nodeId)?.activePhaseId;
 const old=phaseSummary(before.skillTree,bound),next=phaseSummary(after.skillTree,bound);
 const added=after.skillTree.accessGrants.filter(g=>!before.skillTree.accessGrants.some(old=>old.nodeId===g.nodeId));
 return {before:{...old,sp:before.sp},after:{...next,sp:after.sp,rewardDelta:(after.sp||0)-(before.sp||0),
  newEligibility:added.map(g=>after.skillTree.nodes.find(n=>n.id===g.nodeId)?.title||g.nodeId),retainedEligibility:true}};
}
