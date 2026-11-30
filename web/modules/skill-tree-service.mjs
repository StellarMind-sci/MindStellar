import { migrateSkillTreeState, mutateSkillTreeState, validateSkillTreeData, classifySkillTreeData, evaluateNode } from './skill-tree-domain.mjs';
import {retireUntouchedLegacyTree} from './skill-tree-retirement.mjs';

export function createSkillTreeService(api, {legacyTreeData = []} = {}) {
  let queue = Promise.resolve();
  const listeners = new Set();
  const enabled = () => api.isEnabled ? api.isEnabled() : true;
  const readSnapshot = () => {
    const state = api.getState();
    return structuredClone({data: state.skillTree, sp: state.sp || 0,
      revision: state.skillTree?.revision || 0, enabled: enabled()});
  };
  const publish = () => {
    const snapshot = readSnapshot();
    for (const listener of listeners) {
      try { listener(structuredClone(snapshot)); } catch { /* A consumer cannot fail a persisted transaction. */ }
    }
    return snapshot;
  };
  const enqueue = work => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };
  function checkRevision(expected) {
    if ((api.getState().skillTree?.revision || 0) !== expected) throw new Error('技能数据已更新，请重新打开后重试');
  }
  return {
    readSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    initialize() {
      return enqueue(async () => {
        const format = classifySkillTreeData(api.getState().skillTree);
        if (format === 'unknown-corrupt') throw new Error('技能数据格式无效，请选择有效备份');
        if (format !== 'valid-new') {
          const ok = await api.commit(draft => {migrateSkillTreeState(draft, legacyTreeData);retireUntouchedLegacyTree(draft,legacyTreeData);});
          if (ok === false) throw new Error('技能保存失败，请重试');
        }
        const probe=structuredClone(api.getState());
        if(retireUntouchedLegacyTree(probe,legacyTreeData)){
          const ok=await api.commit(draft=>retireUntouchedLegacyTree(draft,legacyTreeData));
          if(ok===false)throw new Error('技能保存失败，请重试');
        }
        return publish();
      });
    },
    // Trusted local host only. AI dispatch remains data-only and cannot supply mutators.
    recordLearning(request, mutateHost) {
      const intent = structuredClone(request);
      return enqueue(async () => {
        const expected = intent.expectedRevision ?? (api.getState().skillTree?.revision || 0);
        const wasEnabled = enabled();
        const guard = () => {
          checkRevision(expected);
          if (enabled() !== wasEnabled) throw new Error('技能树状态已改变，请重试');
        };
        let pending = false, outcome;
        const ok = await api.commit(draft => {
          checkRevision(expected);
          // Metadata edits never reconstruct allocations or resolve pending intent.
          // This trusted host path also preserves legacy records without exact minutes.
          if(intent.metadataOnly){
            const session=draft.sessions?.find(s=>s.id===intent.sourceId);
            if(!session)throw new Error('找不到学习记录');
            pending=!!session.pendingSkillAllocation;
            const result=mutateHost(draft,{pending});
            if(result?.then)throw new Error('学习提交必须同步执行');
            return;
          }
          const allocations = intent.allocations || [];
          const existingSource=draft.skillTree?.learningSources?.some(s=>s.id===intent.sourceId)||draft.sessions?.some(s=>s.id===intent.sourceId);
          if(!wasEnabled&&(existingSource||allocations.length&&!intent.allowPending))throw new Error('技能树已停用，请启用后修改能力分配');
          if (!Number.isFinite(intent.totalMinutes) || intent.totalMinutes < 0 || !intent.sourceId ||
              allocations.some(row => !Number.isFinite(row.minutes) || row.minutes < 0) ||
              new Set(allocations.map(row => row.nodeId)).size !== allocations.length ||
              allocations.length && Math.abs(allocations.reduce((n,row)=>n+row.minutes,0)-intent.totalMinutes)>1e-7) throw new Error('分配分钟合计必须等于学习时长');
          pending = allocations.length > 0 && (!wasEnabled || allocations.some(row => {
            const node = draft.skillTree.nodes.find(n => n.id === row.nodeId);
            const previous=draft.skillTree.allocations.find(a=>a.sourceId===intent.sourceId&&a.nodeId===row.nodeId);
            if(previous&&previous.phaseId===row.phaseId&&row.minutes<=previous.minutes)return false;
            return !node || node.archived || row.phaseId && row.phaseId !== node.activePhaseId ||
              draft.skillTree.trees.find(t=>t.id===node.treeId)?.archived ||
              draft.skillTree.domains.find(d=>d.id===node.domainId)?.archived ||
              intent.allowPending && !evaluateNode(draft.skillTree,row.nodeId).canLearn;
          }));
          if (pending && !intent.allowPending) throw new Error('关联能力或阶段已改变，请重新分配');
          if (!pending && allocations.length && allocations.some(row=>{
            const previous=draft.skillTree.allocations.find(a=>a.sourceId===intent.sourceId&&a.nodeId===row.nodeId);
            return !(previous&&previous.phaseId===row.phaseId&&row.minutes<=previous.minutes)&&!evaluateNode(draft.skillTree,row.nodeId).canLearn;
          })) throw new Error('能力尚未解锁，请先完成前置');
          if (!pending && wasEnabled && (allocations.length || draft.skillTree?.learningSources?.some(s=>s.id===intent.sourceId))) outcome = mutateSkillTreeState(draft, {
            type:'learning.allocate', sourceId:intent.sourceId, totalMinutes:intent.totalMinutes,
            allocations, manual:!!intent.manual, startNodeId:intent.startNodeId
          });
          const result = mutateHost(draft, {pending});
          if (result?.then) throw new Error('学习提交必须同步执行');
        }, {guard});
        if (ok === false) throw new Error('技能保存失败，请重试');
        return {snapshot:publish(), ...outcome, pending};
      });
    },
    // Trusted in-process settlement only; callbacks are never model tool arguments.
    atomicCommand(command, expectedRevision, actor, settle, authorize = () => {}) {
      const intent = structuredClone(command);
      return enqueue(async () => {
        const guard = () => {checkRevision(expectedRevision);if(!enabled())throw new Error('请先启用技能树');authorize(api.getState());};
        guard();let outcome;
        const ok=await api.commit(draft=>{
          guard();authorize(draft);
          outcome=mutateSkillTreeState(draft,intent,{actor});
          if(settle(draft,outcome)?.then)throw new Error('技能结算必须同步执行');
        },{guard});
        if(ok===false)throw new Error('技能保存失败，请重试');
        return {snapshot:publish(),...outcome};
      });
    },
    dispatch(command, expectedRevision, actor = 'user') {
      // Capture caller data immediately, before waiting for earlier durable writes.
      const intent = structuredClone(command);
      return enqueue(async () => {
        if (!enabled()) throw new Error('请先启用技能树');
        const expected = expectedRevision ?? (api.getState().skillTree?.revision || 0);
        let outcome;
        const guard = () => {
          checkRevision(expected);
          if (!enabled()) throw new Error('请先启用技能树');
        };
        const ok = await api.commit(draft => {
          if ((draft.skillTree?.revision || 0) !== expected) throw new Error('技能数据已更新，请重新打开后重试');
          outcome = mutateSkillTreeState(draft, intent, {actor});
        }, {guard});
        if (ok === false) throw new Error('技能保存失败，请重试');
        return {snapshot: publish(), ...outcome};
      });
    }
  };
}
