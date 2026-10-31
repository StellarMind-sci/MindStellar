// Read-only projections shared by manual confirmation, Advisor cards and history.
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
