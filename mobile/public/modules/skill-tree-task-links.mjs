/** Tasks remain in the host store; node details project their skillNodes links. */
export function createSkillTaskLinks(api,service,bridge={}){
 const listeners=new Set();let queue=Promise.resolve(),taskSignature=JSON.stringify(api.getState().tasks||[]);
 const listForNode=nodeId=>(api.getState().tasks||[]).filter(t=>(t.skillNodes||[]).includes(nodeId)).map(t=>structuredClone(t));
 function requireNode(state,nodeId){
  if(!service.readSnapshot().enabled)throw Error('请先启用技能树');
  const d=state.skillTree,node=d?.nodes?.find(n=>n.id===nodeId&&!n.archived);
  if(!node||d.trees.find(t=>t.id===node.treeId)?.archived||d.domains.find(g=>g.id===node.domainId)?.archived)throw Error('能力已归档或删除，请重新选择');
  return node;
 }
 const notify=({refresh=true}={})=>{taskSignature=JSON.stringify(api.getState().tasks||[]);if(refresh)bridge.refresh?.();for(const fn of listeners){try{fn();}catch{/* Saved task data remains valid if a detached view cannot redraw. */}}};
 const stateChanged=()=>{if(JSON.stringify(api.getState().tasks||[])!==taskSignature)notify({refresh:false});};
 globalThis.addEventListener?.('mindstellar-state-changed',stateChanged);
 function mutate(fn){const work=queue.then(async()=>{let result;const ok=await api.commit(draft=>{result=fn(draft);});if(ok===false)throw Error('任务保存失败，请重试');notify();return structuredClone(result);});queue=work.catch(()=>{});return work;}
 return {listForNode,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},notify,destroy(){globalThis.removeEventListener?.('mindstellar-state-changed',stateChanged);listeners.clear();},
  createTask(nodeId){return mutate(draft=>{const node=requireNode(draft,nodeId);draft.tasks||=[];const existing=draft.tasks.find(t=>!t.completed&&(t.skillNodes||[]).includes(nodeId));if(existing)return existing;const task={id:crypto.randomUUID(),title:node.title||node.name,subject:'其他',priority:'medium',deadline:null,deadlineTime:'',skillNodes:[nodeId],completed:false,completedAt:null,createdAt:new Date().toISOString()};draft.tasks.push(task);return task;});},
  linkTask(nodeId,taskId){return mutate(draft=>{requireNode(draft,nodeId);const task=draft.tasks?.find(t=>t.id===taskId);if(!task)throw Error('任务已删除，请重新选择');task.skillNodes=[...new Set([...(task.skillNodes||[]),nodeId])];return task;});},
  unlinkTask(nodeId,taskId){return mutate(draft=>{const task=draft.tasks?.find(t=>t.id===taskId);if(!task)throw Error('任务已删除，请刷新');task.skillNodes=(task.skillNodes||[]).filter(id=>id!==nodeId);return task;});}
 };
}
