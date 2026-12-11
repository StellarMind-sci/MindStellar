import {classifySkillTreeData} from './skill-tree-domain.mjs';
export function validateSkillTreeBackup(state){
 if(classifySkillTreeData(state.skillTree)==='unknown-corrupt')throw Error('技能数据损坏，请选择有效备份。');
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const allocations=rows=>{if(!Array.isArray(rows)||rows.some(r=>!object(r)||typeof r.nodeId!=='string'||!r.nodeId||typeof r.phaseId!=='string'||!r.phaseId||!Number.isFinite(r.minutes)||r.minutes<0))throw Error('学习分配数据损坏，请选择有效备份。');};
 for(const s of state.sessions||[]){
  if(s.skillAllocations!==undefined)allocations(s.skillAllocations);
  if(s.pendingSkillAllocation!==undefined){const p=s.pendingSkillAllocation;if(!object(p)||typeof p.sourceId!=='string'||!p.sourceId||!Number.isFinite(p.totalMinutes)||p.totalMinutes<0||typeof p.reason!=='string')throw Error('待处理学习分配数据损坏，请选择有效备份。');allocations(p.allocations);if(p.allocations.reduce((sum,r)=>sum+r.minutes,0)>p.totalMinutes+1e-8)throw Error('学习分配超过实际时长，请选择有效备份。');}
 }
}
