import {mutateSkillTreeState,validateSkillTreeData} from './skill-tree-domain.mjs';
import {BUILTIN_SKILL_TREE_TEMPLATES} from './skill-tree-templates.mjs';
// One-time user-requested catalog reset. Only tree visibility changes; all old
// nodes, phases, layouts, references and learning ledgers remain recoverable.
export function retireUntouchedLegacyTree(state,legacyTreeData=[]){
 const data=state.skillTree;if(!data?.migration?.legacySnapshot||data.migration.version>=2)return false;
 const definitions=Array.isArray(legacyTreeData)?legacyTreeData:legacyTreeData.nodes||[];
 if(!definitions.length&&!data.nodes.some(n=>n.legacy))return false;
 const existingNodeIds=new Set(data.nodes.map(n=>n.id)),oldAccessGrants=structuredClone(data.accessGrants),matches=[];
 for(const template of BUILTIN_SKILL_TREE_TEMPLATES){
  const links=new Set(template.nodes.flatMap(n=>(n.externalLinks||[]).map(l=>l.url)));
  matches.push([...data.trees].sort((a,b)=>Number(!!a.archived)-Number(!!b.archived)).find(t=>!matches.includes(t.id)&&[...links].every(url=>data.nodes.some(n=>n.treeId===t.id&&n.externalLinks?.some(l=>l.url===url))))?.id);
 }
 // Template commands validate their input. Keep the original active selection
 // valid until all missing curricula exist, then change visibility together.
 const retained=[];
 let firstTree;
 for(const [index,template] of BUILTIN_SKILL_TREE_TEMPLATES.entries()){
  let existing=state.skillTree.trees.find(t=>t.id===matches[index]);
  if(!existing){mutateSkillTreeState(state,{type:'template.apply',templateId:template.id,mode:'new'});existing=state.skillTree.trees.find(t=>t.id===state.skillTree.activeTreeId);}
  retained.push(existing.id);
  firstTree??=existing.id;
 }
 // mutateSkillTreeState replaces the validated snapshot after each transaction.
 state.skillTree.accessGrants=[...oldAccessGrants,...state.skillTree.accessGrants.filter(g=>!existingNodeIds.has(g.nodeId))];
 for(const tree of state.skillTree.trees)tree.archived=!retained.includes(tree.id);
 state.skillTree.activeTreeId=firstTree;state.skillTree.viewState.currentRouteId=state.skillTree.routes.find(r=>r.treeId===firstTree)?.id||null;
 state.skillTree.viewState.currentDomainId=null;state.skillTree.migration.version=2;
 state.skillTree.revision++;validateSkillTreeData(state.skillTree);return true;
}
