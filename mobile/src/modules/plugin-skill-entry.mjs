import {initializeSkillTreeRuntime} from './skill-tree-runtime.mjs';
import {createSkillTreeKnowledgeAdapter} from './skill-tree-knowledge.mjs';
import {createSkillTreeAdvisorAdapter} from './skill-tree-advisor.mjs';
export function activate(api,{host}){
 const skillTree=initializeSkillTreeRuntime(api);
 const knowledge=createSkillTreeKnowledgeAdapter({source:api,skillTree,workspace:()=>host.knowledgeWorkspace()});
 host.advisor.setSkillEvidenceResolver(knowledge.resolveEvidence);
 skillTree.setAdapters({knowledge,advisor:createSkillTreeAdvisorAdapter({source:api,advisor:host.advisor,skillTree,resolveEvidence:knowledge.resolveEvidence})});
 return skillTree;
}
