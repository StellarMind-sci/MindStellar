import { BUILTIN_SKILL_TREE_TEMPLATES } from './skill-tree-templates.mjs';
import {skillViewKey,visibleSkillNodes,readSkillLayout} from './skill-tree-layout.mjs';

const copy = value => structuredClone(value);
const fail = message => { throw new Error(message); };
const total = (rows, field) => rows.reduce((sum, row) => sum + row[field], 0);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const text = value => typeof value === 'string' && value.length > 0;
const positive = value => finite(value) && value > 0;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let sequence = 0;
const collections = ['trees', 'domains', 'nodes', 'routes', 'phases', 'allocations', 'learningSources', 'spContributions', 'calibrations', 'milestoneClaims', 'accessGrants', 'templates'];
const fields = {
  tree: ['id', 'title', 'name'],
  domain: ['id', 'treeId', 'title', 'name', 'position', 'color'],
  node: ['id', 'treeId', 'domainId', 'title', 'name', 'goal', 'notes', 'externalLinks', 'position', 'prerequisites', 'waivePrerequisites'],
  route: ['id', 'treeId', 'title', 'name', 'nodeIds']
};
const keys = {tree: 'trees', domain: 'domains', node: 'nodes', route: 'routes'};
function whitelist(value, allowed) {
  if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) fail('不允许的字段或数据格式');
}
function get(data, key, id) {
  return data[key].find(row => row.id === id) || fail('对象已失效');
}
function available(data, node) {
  return !node.archived && !(data.migration.pendingRepairs || []).some(row => row.nodeId === node.id) && !get(data, 'trees', node.treeId).archived &&
    (!node.domainId || !get(data, 'domains', node.domainId).archived);
}
function phaseTotals(data, phaseId) {
  return {
    actualMinutes: total(data.allocations.filter(row => row.phaseId === phaseId), 'minutes'),
    spMinutes: total(data.spContributions.filter(row => row.phaseId === phaseId), 'minutes'),
    calibrationMinutes: total(data.calibrations.filter(row => row.phaseId === phaseId), 'minutes')
  };
}
function progressOf(data, phase) {
  const amounts = phaseTotals(data, phase.id);
  return phase.targetMinutes > 0 ? Math.max(0, Math.min(100,
    (amounts.actualMinutes + amounts.spMinutes + amounts.calibrationMinutes) / phase.targetMinutes * 100)) : 0;
}
export function createSkillTreeData() {
  return { version: 1, revision: 0, ...Object.fromEntries(collections.map(key => [key, []])),
    activeTreeId: null, settings: {minutesPerSP: 18, spCapPercent: 30}, viewState: {}, migration: {completed: true} };
}
export function evaluateNode(data, id) {
  const node = data.nodes.find(row => row.id === id);
  if (!node) return {phase: null, progress: 0, actualMinutes: 0, spMinutes: 0, calibrationMinutes: 0, canLearn: false, missingPrerequisites: []};
  const phase = get(data, 'phases', node.activePhaseId);
  const missingPrerequisites = (node.prerequisites || []).filter(rule => {
    const parent = data.nodes.find(row => row.id === rule.nodeId);
    if (!parent || !available(data, parent)) return true;
    // Only retired, completed stages count as historical qualification. A calibration
    // reduction of the current stage must not unlock newly created successors.
    const history = data.phases.some(row => row.nodeId === parent.id && row.id !== parent.activePhaseId && row.completed);
    return !history && progressOf(data, get(data, 'phases', parent.activePhaseId)) < (rule.threshold ?? 100);
  });
  return {phase, progress: progressOf(data, phase), ...phaseTotals(data, phase.id), missingPrerequisites,
    canLearn: available(data, node) && !!(node.waivePrerequisites || !missingPrerequisites.length || data.accessGrants.some(row => row.nodeId === id))};
}
function checkGraph(data) {
  const visiting = new Set(), visited = new Set();
  function visit(node) {
    if (visiting.has(node.id)) fail('前置关系形成环路');
    if (visited.has(node.id)) return;
    visiting.add(node.id);
    for (const rule of node.prerequisites || []) {
      whitelist(rule, ['nodeId', 'threshold']);
      if (!text(rule.nodeId) || rule.threshold !== undefined && (!positive(rule.threshold) || rule.threshold > 100)) fail('前置阈值无效');
      const parent = get(data, 'nodes', rule.nodeId);
      if (parent.treeId !== node.treeId) fail('前置能力不属于当前技能树');
      visit(parent);
    }
    visiting.delete(node.id);
    visited.add(node.id);
  }
  data.nodes.forEach(visit);
}
function cleanTemplate(data, treeId, domainId, id, title) {
  get(data, 'trees', treeId);
  if (domainId && get(data, 'domains', domainId).treeId !== treeId) fail('领域不属于当前技能树');
  const nodes = data.nodes.filter(node => node.treeId === treeId && available(data, node) && (!domainId || node.domainId === domainId));
  const ids = new Set(nodes.map(node => node.id));
  return {id, title, domains: data.domains.filter(row => row.treeId === treeId && !row.archived && !get(data, 'trees', row.treeId).archived && (!domainId || row.id === domainId)).map(row => ({id: row.id, title: row.title || row.name || '', ...(row.color ? {color: row.color} : {}), ...(row.position ? {position: copy(row.position)} : {})})),
    nodes: nodes.map(node => ({id: node.id, title: node.title || node.name || '', ...(node.domainId ? {domainId: node.domainId} : {}), ...(node.externalLinks ? {externalLinks: copy(node.externalLinks)} : {}), position: copy(node.position || {}), prerequisites: (node.prerequisites || []).filter(rule => ids.has(rule.nodeId)).map(copy), waivePrerequisites: !!node.waivePrerequisites, targetMinutes: get(data, 'phases', node.activePhaseId).targetMinutes, goal: get(data, 'phases', node.activePhaseId).goal || ''})),
    routes: data.routes.filter(row => row.treeId === treeId && !row.archived).map(row => ({id: row.id, title: row.title || row.name || '', nodeIds: (row.nodeIds || []).filter(id => ids.has(id))})).filter(row => row.nodeIds.length)};
}

// Work on a disposable copy so direct callers get the same atomic failure contract as
// service callers. The host remains responsible for atomic durable persistence.
export function mutateSkillTreeState(state, command, options = {}) {
  const draft = copy(state);
  draft.skillTree ??= createSkillTreeData();
  const result = apply(draft, command, options);
  state.skillTree = draft.skillTree;
  if (draft.sp !== undefined) state.sp = draft.sp;
  if (draft.spHistory !== undefined) state.spHistory = draft.spHistory;
  return result;
}
function apply(state, c, {actor = 'user', now = new Date().toISOString(), id = () => `skill-${Date.now()}-${++sequence}`} = {}) {
  const data = state.skillTree;
  validateSkillTreeData(data);
  if (!object(c) || !text(c.type)) fail('技能操作无效');
  if (!['user', 'advisor'].includes(actor)) fail('操作来源无效');
  const [kind, action] = c.type.split('.');
  const structural = Object.hasOwn(keys, kind);
  if (actor !== 'user' && !structural && !['reference.add', 'reference.remove', 'template.save', 'template.apply', 'phase.target'].includes(c.type)) fail('成长操作需要用户操作');
  const uid = () => { const value = typeof id === 'function' ? id() : `${id}-${++sequence}`; if (!text(value)) fail('标识无效'); return value; };
  const find = (key, keyId) => get(data, key, keyId);
  const nodeFor = () => find('nodes', c.nodeId || c.id);
  const usable = node => { if (!available(data, node)) fail('能力已归档，请先恢复'); };
  const learnable = node => { usable(node); if (!evaluateNode(data, node.id).canLearn) fail('请先完成前置能力'); };
  const newPhase = (node, minutes, goal = '') => {
    if (!finite(minutes) || minutes < 0 || typeof goal !== 'string') fail('目标分钟或目标描述无效');
    const phase = {id: uid(), nodeId: node.id, targetMinutes: minutes, goal, createdAt: now};
    data.phases.push(phase); node.activePhaseId = phase.id; return phase;
  };
  const affected = new Set();
  let result = null;
  const events = [];
  const operationId = c.operationId || uid();
  const ledger = (delta, reason, extra = {}) => {
    state.sp = (state.sp || 0) + delta;
    (state.spHistory ??= []).push({delta, amount: delta, reason, date: now, balance: state.sp, operationId, ...extra});
  };
  if (structural) {
    const key = keys[kind];
    if (action === 'create') {
      whitelist(c.data, [...fields[kind], ...(kind === 'node' ? ['targetMinutes'] : [])]);
      const value = copy(c.data); value.id ??= uid();
      if (!text(value.id) || data[key].some(row => row.id === value.id)) fail('标识无效或重复');
      if (kind === 'tree') {
        data.activeTreeId = value.id;
        data.viewState.currentRouteId = null; data.viewState.currentDomainId = null;
      } else {
        value.treeId ??= data.activeTreeId;
        if (find('trees', value.treeId).archived) fail('技能树已归档');
      }
      if (kind === 'node') {
        const minutes = value.targetMinutes ?? 0; delete value.targetMinutes;
        value.prerequisites ??= []; value.references = [];
        newPhase(value, minutes, value.goal || ''); delete value.goal;
      }
      data[key].push(value); result = value;
      if (kind==='node' && value.position && value.treeId===data.activeTreeId && visibleSkillNodes(data).some(n=>n.id===value.id)) {
        const layout=readSkillLayout(data).positions;layout[value.id]=copy(value.position);
        (data.viewState.layouts ??= {})[skillViewKey(data)]=layout;
      }
    } else {
      const value = find(key, c.id);
      if (kind === 'tree' && action === 'select') {
        if (value.archived) fail('技能树已归档，请先恢复');
        data.activeTreeId = value.id; data.viewState.currentRouteId = null; data.viewState.currentDomainId = null;
      } else if (action === 'update') {
        whitelist(c.patch, fields[kind].filter(field => !['id', 'treeId'].includes(field)));
        const patch = copy(c.patch);
        if (kind === 'node' && patch.goal !== undefined) {
          if (typeof patch.goal !== 'string') fail('目标描述必须为文字');
          find('phases', value.activePhaseId).goal = patch.goal;
          delete patch.goal;
        }
        if (kind === 'node' && patch.position && value.treeId === data.activeTreeId && visibleSkillNodes(data).some(n=>n.id===value.id)) {
          const layout=readSkillLayout(data).positions; layout[value.id]=copy(patch.position);
          (data.viewState.layouts ??= {})[skillViewKey(data)]=layout;
        }
        Object.assign(value, patch);
      } else if (action === 'archive' || action === 'restore') {
        if (kind === 'node' && action === 'restore' && (data.migration.pendingRepairs || []).some(row => row.nodeId === value.id)) fail('请先确认并修复旧前置关系，再恢复能力');
        if (kind === 'tree') {
          if (action === 'restore') data.activeTreeId = value.id;
          else if (data.activeTreeId === value.id) data.activeTreeId = data.trees.find(t=>t.id!==value.id&&!t.archived)?.id || null;
          data.viewState.currentRouteId = null; data.viewState.currentDomainId = null;
        }
        value.archived = action === 'archive';
      } else if (kind === 'node' && action === 'repair') {
        if (actor !== 'user' || c.confirmed !== true) fail('修复前置关系需要用户确认');
        if (!(data.migration.pendingRepairs || []).some(row => row.nodeId === value.id)) fail('能力没有待修复的旧关系');
        if (!Array.isArray(c.prerequisites)) fail('修复前置格式无效');
        value.prerequisites = copy(c.prerequisites);
        checkGraph(data);
        data.migration.pendingRepairs = data.migration.pendingRepairs.filter(row => row.nodeId !== value.id);
      } else fail('操作无效');
      result = value;
    }
  } else if (c.type === 'learning.allocate') {
    if (!text(c.sourceId) || !finite(c.totalMinutes) || c.totalMinutes < 0 || !Array.isArray(c.allocations)) fail('学习记录或时长无效');
    const rows = c.allocations;
    if (new Set(rows.map(row => row.nodeId)).size !== rows.length || rows.length && Math.abs(total(rows, 'minutes') - c.totalMinutes) > 1e-7) fail('分配合计必须等于实际时长');
    const previous = data.allocations.filter(row => row.sourceId === c.sourceId);
    const source = data.learningSources.find(row => row.id === c.sourceId);
    const intended = rows.map(row => {
      whitelist(row, ['nodeId', 'phaseId', 'minutes']);
      if (!positive(row.minutes)) fail('请输入有效分钟数');
      const node = find('nodes', row.nodeId), old = previous.find(item => item.nodeId === row.nodeId);
      const phaseId = old?.phaseId || row.phaseId || node.activePhaseId;
      if (row.phaseId && row.phaseId !== phaseId || !old && phaseId !== node.activePhaseId) fail('阶段已改变');
      return {node, old, phaseId, minutes: row.minutes};
    });
    if (source && source.totalMinutes === c.totalMinutes && intended.every(row => row.old && row.old.phaseId === row.phaseId && row.old.minutes === row.minutes) && previous.every(row => row.minutes === 0 || intended.some(item => item.node.id === row.nodeId))) return {result: null, events: []};
    for (const row of intended) if (!row.old || row.minutes > row.old.minutes) learnable(row.node);
    for (const old of previous) if (!intended.some(row => row.node.id === old.nodeId)) {
      if (old.minutes) { old.minutes = 0; old.revisions.push({at: now, minutes: 0}); affected.add(old.phaseId); }
    }
    for (const row of intended) {
      if (row.old) { if (row.old.minutes !== row.minutes) {row.old.minutes = row.minutes; row.old.revisions.push({at: now, minutes: row.minutes});} }
      else data.allocations.push({id: uid(), sourceId: c.sourceId, nodeId: row.node.id, phaseId: row.phaseId, minutes: row.minutes, manual: !!c.manual, revisions: [{at: now, minutes: row.minutes}]});
      affected.add(row.phaseId);
    }
    if (rows.length && c.startNodeId && !rows.some(row => row.nodeId === c.startNodeId)) fail('起始能力必须属于本次分配');
    if (source) {
      source.totalMinutes = c.totalMinutes;
      source.revisions.push({at: now, totalMinutes: c.totalMinutes});
    } else {
      data.learningSources.push({id: c.sourceId, totalMinutes: c.totalMinutes, createdAt: now, revisions: [{at: now, totalMinutes: c.totalMinutes}]});
      if (rows.length) data.viewState.lastLearnedNodeId = c.startNodeId || rows.map(row => row.nodeId).sort()[0];
    }
  } else if (c.type === 'sp.contribute') {
    const old = c.operationId && data.spContributions.find(row => row.operationId === c.operationId);
    if (old) {
      if (old.nodeId !== c.nodeId || old.sp !== c.sp) fail('操作标识已用于另一笔投入');
      return {result: null, events: []};
    }
    const node = nodeFor(); learnable(node);
    const evaluation = evaluateNode(data, node.id);
    if (!Number.isInteger(c.sp) || c.sp <= 0) fail('SP须为正整数');
    if (!finite(state.sp) || state.sp < c.sp) fail('SP余额不足');
    const minutes = c.sp * data.settings.minutesPerSP;
    if (!evaluation.phase.targetMinutes || evaluation.spMinutes + minutes > evaluation.phase.targetMinutes * data.settings.spCapPercent / 100 + 1e-8) fail('超过阶段SP上限');
    ledger(-c.sp, '技能成长', {nodeId: node.id, phaseId: evaluation.phase.id});
    data.spContributions.push({id: uid(), operationId, nodeId: node.id, phaseId: evaluation.phase.id, sp: c.sp, minutes, rate: data.settings.minutesPerSP, at: now});
    affected.add(evaluation.phase.id);
  } else if (c.type === 'calibration.apply') {
    if (actor !== 'user' || c.confirmed !== true) fail('校准需要用户确认');
    const old = data.calibrations.find(row => row.proposalId === c.proposalId);
    if (old) {
      if (old.nodeId !== c.nodeId || old.phaseId !== c.phaseId || old.percent !== c.percent) fail('校准提案标识已使用');
      return {result: null, events: []};
    }
    const node = nodeFor(); usable(node);
    const evaluation = evaluateNode(data, node.id);
    if (node.activePhaseId !== c.phaseId || !Number.isInteger(c.expectedRevision) || c.expectedRevision !== data.revision) fail('建议版本已过期，请重新评估');
    if (!text(c.proposalId) || !finite(c.percent) || c.percent < 0 || c.percent > 100 || !evaluation.phase.targetMinutes) fail('校准参数无效');
    data.calibrations.push({id: uid(), proposalId: c.proposalId, nodeId: node.id, phaseId: c.phaseId, percent: c.percent, targetMinutes: evaluation.phase.targetMinutes, expectedRevision: data.revision, sourceSnapshot: copy(c.sourceSnapshot || {}), minutes: evaluation.phase.targetMinutes * c.percent / 100 - evaluation.actualMinutes - evaluation.spMinutes - evaluation.calibrationMinutes, at: now});
    affected.add(c.phaseId);
  } else if (c.type === 'phase.next' || c.type === 'phase.target') {
    const node = nodeFor(); usable(node);
    const evaluation = evaluateNode(data, node.id);
    if (!positive(c.targetMinutes) || c.goal !== undefined && typeof c.goal !== 'string') fail('请输入有效的阶段目标');
    if (c.type === 'phase.next') {
      if (actor !== 'user' || evaluation.progress < 100) fail('请完成当前阶段后手动开启');
      evaluation.phase.completed = true; evaluation.phase.completedAt = now;
      result = newPhase(node, c.targetMinutes, c.goal || '');
    } else {
      const accumulated = ['allocations', 'spContributions', 'calibrations'].some(key => data[key].some(row => row.phaseId === evaluation.phase.id));
      if (accumulated && (actor !== 'user' || c.confirmed !== true)) fail('目标变更需要用户确认');
      evaluation.phase.targetMinutes = c.targetMinutes;
      if (c.goal !== undefined) evaluation.phase.goal = c.goal;
      affected.add(evaluation.phase.id);
    }
  } else if (c.type === 'settings.update') {
    const patch = c.patch || c.settings;
    whitelist(patch, ['minutesPerSP', 'spCapPercent']); Object.assign(data.settings, copy(patch));
  } else if (c.type === 'view.update') {
    whitelist(c.patch, ['selectedNodeId', 'currentRouteId', 'currentDomainId', 'viewport', 'positions', 'editMode']);
    if (c.patch.currentRouteId) data.viewState.currentDomainId=null;
    if (c.patch.currentDomainId) data.viewState.currentRouteId=null;
    Object.assign(data.viewState, copy(c.patch));
  } else if (c.type === 'layout.save') {
    if (c.viewKey !== skillViewKey(data) || !data.activeTreeId) fail('当前树图已改变，请重新整理');
    if (!object(c.positions)) fail('布局位置无效');
    const visible=new Set(visibleSkillNodes(data).map(n=>n.id));
    if (Object.keys(c.positions).length!==visible.size || Object.keys(c.positions).some(id=>!visible.has(id))) fail('树图节点已改变，请重新整理');
    for (const pos of Object.values(c.positions)) {
      whitelist(pos,['x','y']);
      if (!finite(pos.x)||!finite(pos.y)) fail('布局位置无效');
    }
    (data.viewState.layouts ??= {})[c.viewKey]=copy(c.positions);
  } else if (c.type === 'reference.add') {
    const node = nodeFor();
    whitelist(c.reference, ['id', 'documentId', 'docId', 'title', 'name', 'label', 'kind', 'sourceId', 'selection', 'version', 'revision', 'snapshot', 'status']);
    if (c.reference.documentId && c.reference.docId && c.reference.documentId !== c.reference.docId) fail('资料标识不一致');
    const reference = copy(c.reference);
    reference.documentId ??= reference.docId;
    if (reference.title === undefined && reference.name !== undefined) reference.title = reference.name;
    delete reference.docId; delete reference.name;
    validateReference(reference);
    node.references ??= [];
    const old = node.references.find(row => row.id === reference.id);
    if (old && !same(old, reference)) fail('资料标识已存在，请移除后重新关联');
    if (!old) node.references.push(reference);
  } else if (c.type === 'reference.remove') {
    if (!text(c.referenceId)) fail('资料标识无效');
    const node = nodeFor(); node.references = (node.references || []).filter(row => row.id !== c.referenceId);
  } else if (c.type === 'template.save') {
    const template = cleanTemplate(data, c.treeId || data.activeTreeId, c.domainId, uid(), c.title || '个人模板');
    data.templates.push(template); result = template;
  } else if (c.type === 'template.apply') {
    const template = [...data.templates, ...BUILTIN_SKILL_TREE_TEMPLATES].find(row => row.id === c.templateId) || fail('模板不存在');
    validateTemplate(template);
    let treeId = c.treeId || data.activeTreeId;
    if (c.mode === 'new' || !treeId) {
      data.viewState.currentRouteId=null; data.viewState.currentDomainId=null;
      treeId = uid(); data.trees.push({id: treeId, title: c.title || template.title}); data.activeTreeId = treeId;
    }
    if (find('trees', treeId).archived) fail('技能树已归档');
    const existing = data.nodes.filter(row => row.treeId === treeId && !row.archived);
    const left = Math.min(80, ...template.nodes.map(row => row.position?.x ?? 80), ...template.domains.map(row => row.position?.x ?? 20));
    const offset = existing.length ? Math.max(...existing.map(row => row.position?.x ?? 80)) + 340 - left : 0;
    const placed = (row, fallback) => offset ? {x: (row.position?.x ?? fallback) + offset, y: row.position?.y ?? fallback} : copy(row.position || {});
    const mapping = new Map([...template.domains, ...template.nodes, ...template.routes].map(row => [row.id, uid()]));
    for (const row of template.domains) data.domains.push({...copy(row), position: placed(row, 20), id: mapping.get(row.id), treeId});
    for (const row of template.nodes) {
      const node = {id: mapping.get(row.id), treeId, title: row.title || row.name || '', position: placed(row, 80), ...(row.externalLinks ? {externalLinks: copy(row.externalLinks)} : {}), waivePrerequisites: !!row.waivePrerequisites, prerequisites: (row.prerequisites || []).map(rule => ({...rule, nodeId: mapping.get(rule.nodeId)})), references: []};
      if (row.domainId) node.domainId = mapping.get(row.domainId);
      newPhase(node, row.targetMinutes, row.goal || ''); data.nodes.push(node);
    }
    for (const row of template.routes) data.routes.push({...copy(row), id: mapping.get(row.id), treeId, nodeIds: row.nodeIds.map(nodeId => mapping.get(nodeId))});
    if (template.routes.length && BUILTIN_SKILL_TREE_TEMPLATES.includes(template)) data.viewState.currentRouteId = mapping.get(template.routes[0].id);
  } else fail('未知技能操作');
  validateSkillTreeData(data);
  for (const node of data.nodes) if (evaluateNode(data, node.id).canLearn && !data.accessGrants.some(row => row.nodeId === node.id)) data.accessGrants.push({id: uid(), nodeId: node.id, reason: 'prerequisites', at: now});
  // Settle only phases changed by this operation. Archived or unrelated stages can
  // never acquire rewards as a side effect of editing another object.
  for (const phaseId of affected) {
    const phase = find('phases', phaseId), node = find('nodes', phase.nodeId);
    if (!available(data, node) || !phase.targetMinutes) continue;
    for (const [threshold, reward] of [[50, 5], [100, 15]]) {
      if (progressOf(data, phase) >= threshold && !data.milestoneClaims.some(row => row.phaseId === phaseId && row.threshold === threshold)) {
        data.milestoneClaims.push({id: uid(), phaseId, threshold, reward, operationId, at: now});
        ledger(reward, '技能里程碑', {nodeId: node.id, phaseId, threshold});
        events.push({type: 'skill.milestone', nodeId: node.id, phaseId, threshold, operationId});
      }
    }
  }
  data.revision++;
  return {result: copy(result), events};
}

function validateReference(row) {
  whitelist(row, ['id', 'documentId', 'title', 'label', 'kind', 'sourceId', 'selection', 'version', 'revision', 'snapshot', 'status']);
  if (!text(row.id) || !text(row.documentId)) fail('资料引用无效');
  for (const key of ['title', 'status', 'label', 'kind', 'sourceId']) if (row[key] !== undefined && typeof row[key] !== 'string') fail('资料引用格式无效');
  if (row.kind !== undefined && !['knowledge-document', 'knowledge-quote'].includes(row.kind)) fail('资料类型无效');
}
function staticFields(row, allowed) {
  whitelist(row, allowed);
  if (!text(row.id)) fail('标识无效');
  for (const key of ['title', 'name', 'notes', 'goal', 'color']) if (row[key] !== undefined && typeof row[key] !== 'string') fail('字段必须为文字');
  if (row.archived !== undefined && typeof row.archived !== 'boolean') fail('归档状态无效');
  if (row.waivePrerequisites !== undefined && typeof row.waivePrerequisites !== 'boolean') fail('豁免状态无效');
  if (row.legacy !== undefined && !object(row.legacy)) fail('旧能力元数据无效');
  if (row.position !== undefined) {
    whitelist(row.position, ['x', 'y']);
    if (Object.values(row.position).some(value => !finite(value))) fail('位置无效');
  }
  if (row.externalLinks !== undefined && (!Array.isArray(row.externalLinks) || row.externalLinks.some(link => !object(link) || Object.keys(link).some(key => !['name', 'title', 'url'].includes(key)) || Object.values(link).some(value => typeof value !== 'string')))) fail('外部资源无效');
}
function unique(rows, field = 'id') {
  if (rows.some(row => !object(row) || !text(row[field])) || new Set(rows.map(row => row[field])).size !== rows.length) fail('标识无效或重复');
}
function validateTemplate(template) {
  whitelist(template, ['id', 'title', 'domains', 'nodes', 'routes']);
  if (!text(template.id) || typeof template.title !== 'string' || !['domains', 'nodes', 'routes'].every(key => Array.isArray(template[key]))) fail('模板格式无效');
  const data = createSkillTreeData(); data.trees.push({id: 'template'}); data.activeTreeId = 'template';
  for (const row of template.domains) {staticFields(row, ['id', 'title', 'name', 'color', 'position']); data.domains.push({...row, treeId: 'template'});}
  for (const row of template.nodes) {
    staticFields(row, [...fields.node.filter(key => !['treeId', 'notes'].includes(key)), 'targetMinutes']);
    const phaseId = `phase-${row.id}`; const node = {...row, treeId: 'template', activePhaseId: phaseId}; delete node.targetMinutes; delete node.goal;
    data.nodes.push(node); data.phases.push({id: phaseId, nodeId: row.id, targetMinutes: row.targetMinutes, goal: row.goal || ''});
  }
  for (const row of template.routes) {staticFields(row, ['id', 'title', 'name', 'nodeIds']); data.routes.push({...row, treeId: 'template'});}
  validateSkillTreeData(data);
}
export function validateSkillTreeData(data) {
  whitelist(data, ['version', 'revision', ...collections, 'activeTreeId', 'settings', 'viewState', 'migration']);
  if (data.version !== 1 || !Number.isInteger(data.revision) || data.revision < 0) fail('技能数据版本无效');
  for (const key of collections) {if (!Array.isArray(data[key])) fail('技能数据格式无效'); unique(data[key]);}
  whitelist(data.settings, ['minutesPerSP', 'spCapPercent']);
  if (!positive(data.settings.minutesPerSP) || !positive(data.settings.spCapPercent) || data.settings.spCapPercent > 100) fail('技能设置无效');
  whitelist(data.viewState, ['selectedNodeId', 'currentRouteId', 'currentDomainId', 'layouts', 'viewport', 'positions', 'editMode', 'lastLearnedNodeId']);
  whitelist(data.migration, ['completed', 'version', 'legacySnapshot', 'warnings', 'pendingRepairs']);
  if (typeof data.migration.completed !== 'boolean' || data.migration.version !== undefined && (!Number.isInteger(data.migration.version) || data.migration.version < 1)) fail('迁移状态无效');
  if (data.migration.legacySnapshot !== undefined && !object(data.migration.legacySnapshot) || data.migration.warnings !== undefined && (!Array.isArray(data.migration.warnings) || data.migration.warnings.some(value => typeof value !== 'string'))) fail('迁移保护信息无效');
  if (data.migration.pendingRepairs !== undefined) {
    if (!Array.isArray(data.migration.pendingRepairs)) fail('待修复关系格式无效');
    unique(data.migration.pendingRepairs, 'nodeId');
    for (const repair of data.migration.pendingRepairs) {
      whitelist(repair, ['nodeId', 'prerequisites', 'reason']);
      if (!get(data, 'nodes', repair.nodeId).archived || !Array.isArray(repair.prerequisites) || !text(repair.reason)) fail('待修复能力状态无效');
      for (const rule of repair.prerequisites) {
        whitelist(rule, ['nodeId', 'threshold']);
        if (!text(rule.nodeId) || rule.threshold !== undefined && (!positive(rule.threshold) || rule.threshold > 100)) fail('待修复前置格式无效');
      }
    }
  }
  for (const key of ['selectedNodeId', 'lastLearnedNodeId']) if (data.viewState[key] != null) get(data, 'nodes', data.viewState[key]);
  if (data.viewState.currentRouteId != null) get(data, 'routes', data.viewState.currentRouteId);
  if (data.viewState.currentDomainId != null) get(data, 'domains', data.viewState.currentDomainId);
  if (data.viewState.layouts !== undefined) {
    if (!object(data.viewState.layouts)) fail('树图布局无效');
    for (const [key,positions] of Object.entries(data.viewState.layouts)) {
      const separator=key.indexOf(':'),kind=key.slice(0,separator),id=key.slice(separator+1);
      if (!['tree','domain','route'].includes(kind)) fail('树图布局类型无效');
      const owner=get(data,keys[kind],id),treeId=kind==='tree'?owner.id:owner.treeId;
      if (!object(positions)) fail('树图布局无效');
      for (const [nodeId,pos] of Object.entries(positions)) {
        if (get(data,'nodes',nodeId).treeId!==treeId) fail('布局能力不属于该树');
        whitelist(pos,['x','y']); if(!finite(pos.x)||!finite(pos.y)) fail('布局位置无效');
      }
    }
  }
  if (data.viewState.editMode !== undefined && typeof data.viewState.editMode !== 'boolean') fail('视图编辑状态无效');
  if (data.viewState.viewport !== undefined) {
    whitelist(data.viewState.viewport, ['x', 'y', 'zoom']);
    if (Object.values(data.viewState.viewport).some(value => !finite(value)) || data.viewState.viewport.zoom !== undefined && !positive(data.viewState.viewport.zoom)) fail('视图位置无效');
  }
  if (data.viewState.positions !== undefined) {
    if (!object(data.viewState.positions)) fail('视图布局无效');
    for (const [nodeId, position] of Object.entries(data.viewState.positions)) {
      get(data, 'nodes', nodeId); whitelist(position, ['x', 'y']);
      if (Object.values(position).some(value => !finite(value))) fail('视图布局无效');
    }
  }
  for (const [kind, key] of Object.entries(keys)) {
    for (const row of data[key]) {
      staticFields(row, [...fields[kind].filter(field => field !== 'goal'), 'archived', ...(kind === 'node' ? ['activePhaseId', 'references', 'legacy'] : [])]);
      if (kind !== 'tree') get(data, 'trees', row.treeId);
      if (kind === 'node') {
        if (row.domainId && get(data, 'domains', row.domainId).treeId !== row.treeId) fail('领域不属于当前技能树');
        if (!Array.isArray(row.prerequisites)) fail('前置格式无效');
        if (new Set(row.prerequisites.map(rule => rule.nodeId)).size !== row.prerequisites.length) fail('前置重复');
        if (get(data, 'phases', row.activePhaseId).nodeId !== row.id) fail('活动阶段引用无效');
        if (row.references !== undefined) {if (!Array.isArray(row.references)) fail('资料格式无效'); unique(row.references); row.references.forEach(validateReference);}
      }
      if (kind === 'route') {
        if (!Array.isArray(row.nodeIds) || new Set(row.nodeIds).size !== row.nodeIds.length) fail('路线格式无效');
        for (const id of row.nodeIds) if (get(data, 'nodes', id).treeId !== row.treeId) fail('路线能力不属于当前技能树');
      }
    }
  }
  const active = data.trees.filter(row => !row.archived);
  if (data.activeTreeId !== null) {if (!text(data.activeTreeId) || get(data, 'trees', data.activeTreeId).archived) fail('活动技能树无效');}
  if (active.length > 0 && data.activeTreeId === null || active.length === 0 && data.activeTreeId !== null) fail('活动技能树状态冲突');
  for (const phase of data.phases) {
    whitelist(phase, ['id', 'nodeId', 'targetMinutes', 'goal', 'createdAt', 'completed', 'completedAt']);
    const node = get(data, 'nodes', phase.nodeId);
    if (!finite(phase.targetMinutes) || phase.targetMinutes < 0 || phase.completed && !positive(phase.targetMinutes) || phase.goal !== undefined && typeof phase.goal !== 'string' || phase.completed !== undefined && typeof phase.completed !== 'boolean' || node.activePhaseId === phase.id && phase.completed) fail('阶段字段无效');
  }
  for (const source of data.learningSources) {
    whitelist(source, ['id', 'totalMinutes', 'createdAt', 'revisions']);
    if (!finite(source.totalMinutes) || source.totalMinutes < 0 || !text(source.createdAt) || !Array.isArray(source.revisions) || !source.revisions.length) fail('学习来源格式无效');
    for (const revision of source.revisions) {
      whitelist(revision, ['at', 'totalMinutes']);
      if (!text(revision.at) || !finite(revision.totalMinutes) || revision.totalMinutes < 0) fail('学习来源修订无效');
    }
    if (source.revisions.at(-1).totalMinutes !== source.totalMinutes) fail('学习来源修订不一致');
    const minutes = total(data.allocations.filter(row => row.sourceId === source.id), 'minutes');
    if (minutes > 0 && Math.abs(minutes - source.totalMinutes) > 1e-7) fail('学习来源与分配时长不一致');
  }
  for (const key of ['allocations', 'spContributions', 'calibrations']) for (const row of data[key]) {
    const allowed = {allocations: ['id', 'sourceId', 'nodeId', 'phaseId', 'minutes', 'manual', 'revisions', 'migrated'], spContributions: ['id', 'operationId', 'nodeId', 'phaseId', 'sp', 'minutes', 'rate', 'at', 'migrated'], calibrations: ['id', 'proposalId', 'nodeId', 'phaseId', 'percent', 'targetMinutes', 'expectedRevision', 'sourceSnapshot', 'minutes', 'at']}[key];
    whitelist(row, allowed);
    for (const flag of ['manual', 'migrated']) if (row[flag] !== undefined && typeof row[flag] !== 'boolean') fail('成长记录标记无效');
    if (get(data, 'phases', row.phaseId).nodeId !== row.nodeId || !finite(row.minutes) || key !== 'calibrations' && row.minutes < 0) fail('成长记录无效');
    if (key === 'allocations') {
      get(data, 'learningSources', row.sourceId);
      if (!text(row.sourceId) || !Array.isArray(row.revisions) || !row.revisions.length) fail('学习来源或修订记录无效');
      for (const revision of row.revisions) {whitelist(revision, ['at', 'minutes']); if (!text(revision.at) || !finite(revision.minutes) || revision.minutes < 0) fail('学习修订无效');}
      if (row.revisions.at(-1).minutes !== row.minutes) fail('学习修订与当前分配不一致');
    }
    if (key === 'spContributions' && (!text(row.operationId) || !Number.isInteger(row.sp) || row.sp <= 0 || !positive(row.rate) || Math.abs(row.sp * row.rate - row.minutes) > 1e-7)) fail('SP记录无效');
    if (key === 'calibrations' && (!text(row.proposalId) || !finite(row.percent) || row.percent < 0 || row.percent > 100 || !positive(row.targetMinutes) || !Number.isInteger(row.expectedRevision) || !object(row.sourceSnapshot))) fail('校准记录无效');
  }
  for (const [key, field] of [['spContributions', 'operationId'], ['calibrations', 'proposalId']]) unique(data[key], field);
  if (new Set(data.allocations.map(row => JSON.stringify([row.sourceId, row.nodeId]))).size !== data.allocations.length) fail('学习来源重复');
  const claims = new Set();
  for (const row of data.milestoneClaims) {
    whitelist(row, ['id', 'phaseId', 'threshold', 'reward', 'operationId', 'at', 'migrated']); get(data, 'phases', row.phaseId);
    const token = `${row.phaseId}:${row.threshold}`;
    if (![50, 100].includes(row.threshold) || claims.has(token) || row.reward !== (row.threshold === 50 ? 5 : 15) || !text(row.operationId)) fail('领奖记录无效');
    claims.add(token);
  }
  const grants = new Set();
  for (const row of data.accessGrants) {
    whitelist(row, ['id', 'nodeId', 'reason', 'at', 'migrated']); get(data, 'nodes', row.nodeId);
    if (grants.has(row.nodeId) || !text(row.reason)) fail('学习资格记录无效'); grants.add(row.nodeId);
  }
  checkGraph(data);
  data.templates.forEach(validateTemplate);
  return true;
}

// Legacy definitions are a separate format, never an exception to the v1 whitelist.
function validateLegacySkillTreeData(data) {
  whitelist(data, ['branches', 'nodes']);
  if (!Array.isArray(data.branches) || !Array.isArray(data.nodes)) fail('旧技能定义格式无效');
  unique(data.branches); unique(data.nodes);
  for (const branch of data.branches) {
    whitelist(branch, ['id', 'name', 'title', 'color', 'emoji', 'layer0X', 'layer0Y']);
    for (const key of ['name', 'title', 'color', 'emoji']) if (branch[key] !== undefined && typeof branch[key] !== 'string') fail('旧领域格式无效');
    for (const key of ['layer0X', 'layer0Y']) if (branch[key] !== undefined && !finite(branch[key])) fail('旧领域位置无效');
  }
  for (const node of data.nodes) {
    whitelist(node, ['id', 'branch', 'name', 'title', 'desc', 'goal', 'hours', 'requiredHours', 'type', 'unlockCost', 'targets', 'prereqs', 'resources', 'layer', 'posX']);
    for (const key of ['branch', 'name', 'title', 'desc', 'goal', 'type']) if (node[key] !== undefined && typeof node[key] !== 'string') fail('旧能力格式无效');
    for (const key of ['hours', 'requiredHours', 'unlockCost', 'layer', 'posX']) if (node[key] !== undefined && !finite(node[key])) fail('旧能力数值无效');
    for (const key of ['hours', 'requiredHours', 'unlockCost']) if (node[key] !== undefined && node[key] < 0) fail('旧能力数值无效');
    for (const key of ['targets', 'prereqs']) if (node[key] !== undefined && (!Array.isArray(node[key]) || node[key].some(value => typeof value !== 'string'))) fail('旧能力关系无效');
    if (node.prereqs !== undefined && (node.prereqs.some(value => !text(value)) || new Set(node.prereqs).size !== node.prereqs.length)) fail('旧能力前置标识无效或重复');
    if (!finite((node.layer || 0) * 260) || !finite((node.posX || 0) * 110)) fail('旧能力位置无效');
    // Apply exactly the existing v1 external-link contract before accepting a backup.
    staticFields({id: node.id, externalLinks: node.resources}, ['id', 'externalLinks']);
  }
}
export function classifySkillTreeData(value) {
  if (value === undefined) return 'absent';
  try {
    if (object(value) && !Object.hasOwn(value, 'version') && Object.hasOwn(value, 'branches')) {
      validateLegacySkillTreeData(value); return 'supported-legacy';
    }
    validateSkillTreeData(value); return 'valid-new';
  } catch { return 'unknown-corrupt'; }
}
export function migrateSkillTreeState(state, legacyTreeData = []) {
  const format = classifySkillTreeData(state.skillTree);
  if (format === 'valid-new') return state.skillTree;
  if (format === 'unknown-corrupt') fail('技能数据格式无效，请选择有效备份');
  const data = createSkillTreeData();
  const builtin = Array.isArray(legacyTreeData) ? {nodes: legacyTreeData.flatMap(row => row.nodes || row.skills || [row]), branches: []} : legacyTreeData;
  const saved = format === 'supported-legacy' ? state.skillTree : null;
  const definitions = saved || builtin;
  const progress = state.skillProgress || {};
  const now = new Date().toISOString();
  data.migration = {completed: true, version: 1, legacySnapshot: {tree: copy(saved || legacyTreeData), ...(saved ? {builtinTree: copy(legacyTreeData)} : {}), progress: copy(progress)}, warnings: [], pendingRepairs: []};
  const treeId = 'legacy-personal'; data.trees.push({id: treeId, title: '个人技能树'}); data.activeTreeId = treeId;
  for (const branch of definitions.branches || []) data.domains.push({id: branch.id, treeId, title: branch.name || branch.title || '', ...(branch.color ? {color: branch.color} : {}), position: {x: branch.layer0X || 0, y: branch.layer0Y || 0}});
  const visibleNodes = [...(definitions.nodes || [])];
  const oldNodes = [...visibleNodes];
  const definedIds = new Set(visibleNodes.map(row => row.id));
  const visibleIds = new Set(definedIds);
  function retain(nodeId) {
    if (!text(nodeId) || oldNodes.some(row => row.id === nodeId)) return;
    const definition = saved && (builtin.nodes || []).find(row => row.id === nodeId);
    oldNodes.push(definition || {id: nodeId, name: nodeId, hours: 0});
    if (definition) definedIds.add(nodeId);
  }
  Object.keys(progress).forEach(retain);
  for (const session of state.sessions || []) for (const nodeId of session.skillNodes || []) retain(nodeId);
  // Iterate the growing list so every historical prerequisite gets its definition.
  for (let i = 0; i < oldNodes.length; i++) for (const parentId of oldNodes[i].prereqs || []) retain(parentId);
  if (saved) for (const branch of builtin.branches || []) {
    if (!data.domains.some(row => row.id === branch.id) && oldNodes.some(row => row.branch === branch.id))
      data.domains.push({id: branch.id, treeId, title: branch.name || branch.title || branch.id, ...(branch.color ? {color: branch.color} : {})});
  }
  for (const old of oldNodes) {
    if (!text(old.id) || data.nodes.some(row => row.id === old.id)) {data.migration.warnings.push('旧能力标识无效或重复，原始数据已保留'); continue;}
    const record = progress[old.id] || {}, phaseId = `migration-phase-${old.id}`;
    let minutes = (old.hours ?? old.requiredHours ?? 0) * 60;
    if (!finite(minutes) || minutes <= 0) {minutes = 0; data.migration.warnings.push(`请补充能力目标：${old.id}`);}
    const node = {id: old.id, treeId, title: old.name || old.title || old.id, activePhaseId: phaseId, notes: record.manualNotes || '', externalLinks: copy(old.resources || []), prerequisites: (old.prereqs || []).map(nodeId => ({nodeId, threshold: 100})), references: [], position: {x: (old.layer || 0) * 260, y: (old.posX || 0) * 110}, legacy: copy(old)};
    if (old.branch) {
      if (!data.domains.some(row => row.id === old.branch)) {data.domains.push({id: old.branch, treeId, title: old.branch}); data.migration.warnings.push(`请检查旧领域：${old.branch}`);}
      node.domainId = old.branch;
    }
    data.nodes.push(node); data.phases.push({id: phaseId, nodeId: old.id, targetMinutes: minutes, goal: [old.desc || old.goal || '', ...(old.targets || [])].filter(Boolean).join('\n')});
    // Recover catalog history outside the saved tree in an archived state.
    // Historical eligibility is preserved below without activating these nodes.
    if (!visibleIds.has(old.id) || saved && old.type === 'challenge' && !record.unlocked) node.archived = true;
    if (!definedIds.has(old.id)) {
      node.archived = true;
      data.migration.pendingRepairs.push({nodeId: node.id, prerequisites: copy(node.prerequisites), reason: 'missing-definition'});
    }
    if (positive(record.hoursAccumulated)) {
      const totalMinutes = record.hoursAccumulated * 60;
      data.learningSources.push({id: `migration-${old.id}`, totalMinutes, createdAt: now, revisions: [{at: now, totalMinutes}]});
      data.allocations.push({id: `migration-learning-${old.id}`, sourceId: `migration-${old.id}`, nodeId: old.id, phaseId, minutes: totalMinutes, revisions: [{at: now, minutes: totalMinutes}], migrated: true});
    }
    if (positive(record.spInjected)) data.spContributions.push({id: `migration-sp-${old.id}`, operationId: `migration-sp-${old.id}`, nodeId: old.id, phaseId, sp: record.spInjected, minutes: record.spInjected * 18, rate: 18, migrated: true});
  }
  // Reproduce legacy eligibility before replacing its 50% rule with the new strict
  // rule. Challenge nodes still require their explicit old unlock flag.
  function legacyStatus(nodeId, visiting = new Set()) {
    if (visiting.has(nodeId)) return 'locked';
    visiting.add(nodeId);
    const old = definedIds.has(nodeId) && oldNodes.find(row => row.id === nodeId);
    if (!old || old.type === 'challenge' && !progress[nodeId]?.unlocked) return 'locked';
    for (const parentId of old.prereqs || []) {
      const parentStatus = legacyStatus(parentId, new Set(visiting));
      const pct = progressOf(data, get(data, 'phases', get(data, 'nodes', parentId).activePhaseId));
      if (['locked', 'progress'].includes(parentStatus) && pct < 50) return 'locked';
    }
    const pct = progressOf(data, get(data, 'phases', get(data, 'nodes', nodeId).activePhaseId));
    return pct >= 100 ? 'done' : pct >= 50 ? 'deep' : pct > 0 ? 'progress' : 'unlocked';
  }
  for (const node of data.nodes) {
    if (legacyStatus(node.id) !== 'locked') data.accessGrants.push({id: `migration-access-${node.id}`, nodeId: node.id, reason: 'legacy-access', migrated: true});
    for (const threshold of [50, 100]) if (progressOf(data, get(data, 'phases', node.activePhaseId)) >= threshold) data.milestoneClaims.push({id: `migration-claim-${node.id}-${threshold}`, phaseId: node.activePhaseId, threshold, reward: threshold === 50 ? 5 : 15, operationId: `migration-${node.id}`, migrated: true});
  }
  // Broken cycles remain recoverable in the immutable migration snapshot. Keep
  // their nodes archived instead of turning broken prerequisites into open entries.
  try { checkGraph(data); } catch {
    data.migration.warnings.push('旧前置关系无效，已归档相关能力，请按保护快照修复');
    for (const node of data.nodes) {
      if (!data.migration.pendingRepairs.some(row => row.nodeId === node.id)) data.migration.pendingRepairs.push({nodeId: node.id, prerequisites: copy(node.prerequisites), reason: 'invalid-prerequisites'});
      node.archived = true;
      node.prerequisites = [];
    }
  }
  validateSkillTreeData(data); state.skillTree = data; return data;
}

