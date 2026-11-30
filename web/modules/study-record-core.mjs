import {createSkillTreeHost} from './skill-tree-host.mjs';

// The learning ledger belongs to the application. A removed skill plugin must
// not prevent a timer from settling or discard an in-flight allocation intent.
export function createStudyRecordCore(api) {
  const revision=()=>api.getState().skillTree?.revision||0;
  const snapshot=()=>({data:{nodes:[]},revision:revision(),enabled:false,sp:api.getState().sp||0});
  const service={
    readSnapshot:snapshot,
    subscribe:()=>()=>{},
    async recordLearning(request,mutateHost){
      const intent=structuredClone(request),expected=intent.expectedRevision??revision();let pending=false;
      const guard=()=>{if(revision()!==expected)throw Error('技能数据已更新，请重新打开后重试');};
      const saved=await api.commit(draft=>{
        guard();
        if(intent.metadataOnly){
          const old=draft.sessions?.find(s=>s.id===intent.sourceId);if(!old)throw Error('找不到学习记录');
          pending=!!old.pendingSkillAllocation;
        }else{
          const rows=intent.allocations||[];
          if(!intent.sourceId||!Number.isFinite(intent.totalMinutes)||intent.totalMinutes<0||rows.some(row=>!row.nodeId||!Number.isFinite(row.minutes)||row.minutes<0)||new Set(rows.map(row=>row.nodeId)).size!==rows.length||rows.length&&Math.abs(rows.reduce((n,row)=>n+row.minutes,0)-intent.totalMinutes)>1e-7)throw Error('分配分钟合计必须等于学习时长');
          if(draft.sessions?.some(s=>s.id===intent.sourceId)||rows.length&&!intent.allowPending)throw Error('技能树已停用，请启用后修改能力分配');
          pending=rows.length>0;
        }
        if(mutateHost(draft,{pending})?.then)throw Error('学习提交必须同步执行');
      },{guard});
      if(saved===false)throw Error('学习记录未保存，请重试');
      return {snapshot:snapshot(),pending};
    },
  };
  const host=createSkillTreeHost(api,service,api.skillTreeBridge);
  return {...host,service,ready:Promise.resolve(),isReady:()=>true,error:()=>null,
    render:()=>{},refresh:async()=>{},renderSettings:()=>{},openNode:()=>{},setAdapters:()=>{},destroy:()=>{},
    diagnostic:()=>({component:'skill-tree',ready:false,installed:false}),
  };
}
