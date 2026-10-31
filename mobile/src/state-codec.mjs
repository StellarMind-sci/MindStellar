import {validateSkillTreeBackup} from '../../web/modules/skill-tree-backup.mjs';
export const ARRAY_COLLECTIONS = [
  'tasks', 'sessions', 'spHistory', 'events', 'sleepRecords',
  'exerciseRecords', 'keyDates', 'promptTemplates'
];

export const MAP_COLLECTIONS = ['dayRecords', 'weeklyExtensionCount'];
export const TIMETABLE_COLLECTIONS = ['timetableSemesters', 'timetableCourses', 'timetablePlans'];
export const ENTITY_COLLECTIONS = [
  'goals', 'streak', ...ARRAY_COLLECTIONS, 'skillProgress', 'skillHistory',
  'dayRecords', 'weeklyExtensionCount', ...TIMETABLE_COLLECTIONS
];

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge(base, override) {
  const result = clone(base || {});
  if (!isObject(override)) return result;
  for (const [key, value] of Object.entries(override)) {
    if (isObject(value) && isObject(result[key])) result[key] = deepMerge(result[key], value);
    else result[key] = clone(value);
  }
  return result;
}

function validTimestamp(value) {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

function withTimestamp(record, fallbackId, now) {
  const source = isObject(record) ? clone(record) : {};
  const createdAt = validTimestamp(source.createdAt) ? source.createdAt : now;
  return {
    ...source,
    id: String(source.id || fallbackId),
    createdAt,
    updatedAt: validTimestamp(source.updatedAt) ? source.updatedAt : createdAt
  };
}

function normalizeArray(collection, input, now) {
  return (Array.isArray(input) ? input : [])
    .filter(item => isObject(item))
    .map((item, index) => withTimestamp(item, `legacy-${collection}-${index}`, now));
}

function normalizeMapRecords(input, now) {
  const result = {};
  for (const [key, value] of Object.entries(isObject(input) ? input : {})) {
    result[key] = withTimestamp(value, key, now);
  }
  return result;
}

function normalizeWeeklyCounts(input) {
  const result = {};
  for (const [key, value] of Object.entries(isObject(input) ? input : {})) {
    const count = isObject(value) && 'value' in value ? value.value : value;
    result[key] = Number.isFinite(Number(count)) ? Number(count) : 0;
  }
  return result;
}

export function normalizeState(input, defaults = {}, now = new Date().toISOString()) {
  if(isObject(input))validateSkillTreeBackup(input);
  const state = deepMerge(defaults, isObject(input) ? input : {});
  state.tasks = normalizeArray('tasks', state.tasks, now);
  state.sessions = normalizeArray('sessions', state.sessions, now);
  state.spHistory = normalizeArray('spHistory', state.spHistory, now);
  state.events = normalizeArray('events', state.events, now);
  state.sleepRecords = normalizeArray('sleepRecords', state.sleepRecords, now);
  state.exerciseRecords = normalizeArray('exerciseRecords', state.exerciseRecords, now);
  state.keyDates = normalizeArray('keyDates', state.keyDates, now);
  state.promptTemplates = normalizeArray('promptTemplates', state.promptTemplates, now);
  state.goals = withTimestamp(state.goals, 'singleton', now);
  state.streak = withTimestamp(state.streak, 'singleton', now);
  state.settings = withTimestamp(state.settings, 'singleton', now);
  const timetableSource = isObject(state.timetable) ? state.timetable : {};
  const semesters = normalizeArray('timetableSemesters', timetableSource.semesters, now);
  const courses = normalizeArray('timetableCourses', timetableSource.courses, now);
  const plans = normalizeArray('timetablePlans', timetableSource.plans, now);
  state.timetable = {
    selectedSemesterId: timetableSource.selectedSemesterId || semesters[0]?.id || null,
    selectedPlanId: timetableSource.selectedPlanId || plans[0]?.id || null,
    currentWeek: Number.isInteger(Number(timetableSource.currentWeek)) ? Number(timetableSource.currentWeek) : 1,
    semesters,
    courses,
    plans,
  };

  const progress = {};
  for (const [nodeId, value] of Object.entries(isObject(state.skillProgress) ? state.skillProgress : {})) {
    const item = withTimestamp(value, nodeId, now);
    item.nodeId = item.nodeId || nodeId;
    item.history = (Array.isArray(item.history) ? item.history : [])
      .filter(entry => isObject(entry))
      .map((entry, index) => withTimestamp(entry, `${nodeId}-history-${index}`, now));
    progress[nodeId] = item;
  }
  state.skillProgress = progress;
  state.dayRecords = normalizeMapRecords(state.dayRecords, now);
  state.weeklyExtensionCount = normalizeWeeklyCounts(state.weeklyExtensionCount);
  return state;
}

function stripUpdatedAt(value) {
  if (Array.isArray(value)) return value.map(stripUpdatedAt);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => key !== 'updatedAt')
    .map(([key, item]) => [key, stripUpdatedAt(item)]));
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (!isObject(value)) return JSON.stringify(value);
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

function stampRow(row, previous, now) {
  const payload = JSON.parse(row.payload_json);
  if (previous) {
    const previousPayload = JSON.parse(previous.payload_json);
    if (stableStringify(stripUpdatedAt(payload)) === stableStringify(stripUpdatedAt(previousPayload))) {
      row.createdAt = previous.createdAt;
      row.updatedAt = previous.updatedAt;
      payload.createdAt = previous.createdAt;
      payload.updatedAt = previous.updatedAt;
    } else {
      row.createdAt = previous.createdAt || row.createdAt || now;
      row.updatedAt = now;
      payload.createdAt = row.createdAt;
      payload.updatedAt = now;
    }
  } else {
    row.createdAt = row.createdAt || now;
    row.updatedAt = row.updatedAt || row.createdAt;
    payload.createdAt = row.createdAt;
    payload.updatedAt = row.updatedAt;
  }
  row.payload_json = JSON.stringify(payload);
  return row;
}

export function stateToRows(state, now = new Date().toISOString(), previous = []) {
  const source = normalizeState(state, state, now);
  const previousEntities = Array.isArray(previous) ? previous : (previous.entities || []);
  const previousMeta = Array.isArray(previous) ? [] : (previous.meta || []);
  const entityMap = new Map(previousEntities.map(row => [`${row.collection}:${row.id}`, row]));
  const metaMap = new Map(previousMeta.map(row => [row.key, row]));
  const entities = [];
  const meta = [];

  const pushEntity = (collection, value, id, position) => {
    const record = withTimestamp(value, id, now);
    const row = stampRow({
      collection,
      id: String(id),
      payload_json: JSON.stringify(record),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      position
    }, entityMap.get(`${collection}:${id}`), now);
    entities.push(row);
  };

  pushEntity('goals', source.goals, 'singleton', 0);
  pushEntity('streak', source.streak, 'singleton', 0);
  for (const collection of ARRAY_COLLECTIONS) {
    (source[collection] || []).forEach((item, index) => pushEntity(collection, item, item.id, index));
  }
  for (const [nodeId, value] of Object.entries(source.skillProgress || {})) {
    const { history = [], ...progress } = value;
    pushEntity('skillProgress', { ...progress, nodeId }, nodeId, entities.length);
    history.forEach((entry, index) => pushEntity(
      'skillHistory', { ...entry, nodeId, skillProgressId: nodeId, position: index }, `${nodeId}:${entry.id}`, index
    ));
  }
  for (const [date, value] of Object.entries(source.dayRecords || {})) {
    pushEntity('dayRecords', { ...value, date }, date, 0);
  }
  for (const [weekKey, value] of Object.entries(source.weeklyExtensionCount || {})) {
    pushEntity('weeklyExtensionCount', { value }, weekKey, 0);
  }

  (source.timetable?.semesters || []).forEach((item, index) => {
    pushEntity('timetableSemesters', item, item.id, index);
  });
  (source.timetable?.courses || []).forEach((item, index) => {
    pushEntity('timetableCourses', item, item.id, index);
  });
  (source.timetable?.plans || []).forEach((item, index) => {
    pushEntity('timetablePlans', item, item.id, index);
  });

  const reserved = new Set([...ARRAY_COLLECTIONS, 'goals', 'streak', 'skillProgress', 'dayRecords', 'weeklyExtensionCount', 'settings', 'timetable']);
  const stateMeta = {};
  for (const [key, value] of Object.entries(source)) {
    if (!reserved.has(key)) stateMeta[key] = value;
  }
  const pushMeta = (key, value, position) => {
    const previousRow = metaMap.get(key);
    const previousValue = previousRow ? JSON.parse(previousRow.value_json) : null;
    const sameValue = previousRow && stableStringify(value) === stableStringify(previousValue);
    const createdAt = previousRow?.createdAt || now;
    const updatedAt = sameValue ? previousRow.updatedAt : now;
    meta.push({
      id: key,
      key,
      value_json: JSON.stringify(value),
      createdAt,
      updatedAt,
      position
    });
  };
  pushMeta('state_meta', stateMeta, 0);
  pushMeta('settings', source.settings || {}, 1);
  pushMeta('timetableWorkspace', {
    selectedSemesterId: source.timetable?.selectedSemesterId || null,
    selectedPlanId: source.timetable?.selectedPlanId || null,
    currentWeek: source.timetable?.currentWeek || 1,
  }, 2);
  return { entities, meta };
}

function rowPayload(row) {
  const parsed = typeof row.payload_json === 'string' ? JSON.parse(row.payload_json) : clone(row.payload_json);
  return withTimestamp({ ...parsed, id: parsed.id || row.id }, row.id, row.createdAt || new Date().toISOString());
}

export function rowsToState(rows, defaults = {}, now = new Date().toISOString()) {
  const state = deepMerge(defaults, {});
  const entities = Array.isArray(rows) ? rows : (rows.entities || []);
  const meta = Array.isArray(rows) ? [] : (rows.meta || []);
  for (const row of meta) {
    if (row.key === 'state_meta') Object.assign(state, JSON.parse(row.value_json));
    if (row.key === 'settings') state.settings = JSON.parse(row.value_json);
    if (row.key === 'timetableWorkspace') state.timetableWorkspace = JSON.parse(row.value_json);
  }
  for (const collection of ARRAY_COLLECTIONS) state[collection] = [];
  state.skillProgress = {};
  state.dayRecords = {};
  state.weeklyExtensionCount = {};
  const timetableSemesters = [];
  const timetableCourses = [];
  const timetablePlans = [];
  const historyByNode = {};
  const ordered = [...entities].sort((a, b) => (a.position || 0) - (b.position || 0));
  for (const row of ordered) {
    const payload = rowPayload(row);
    if (row.collection === 'goals' || row.collection === 'streak') state[row.collection] = payload;
    else if (ARRAY_COLLECTIONS.includes(row.collection)) state[row.collection].push(payload);
    else if (row.collection === 'skillProgress') state.skillProgress[row.id] = { ...payload, history: [] };
    else if (row.collection === 'skillHistory') {
      const nodeId = payload.nodeId;
      (historyByNode[nodeId] ||= []).push(payload);
    } else if (row.collection === 'dayRecords') state.dayRecords[row.id] = payload;
    else if (row.collection === 'weeklyExtensionCount') state.weeklyExtensionCount[row.id] = Number(payload.value) || 0;
    else if (row.collection === 'timetableSemesters') timetableSemesters.push(payload);
    else if (row.collection === 'timetableCourses') timetableCourses.push(payload);
    else if (row.collection === 'timetablePlans') timetablePlans.push(payload);
  }
  const timetableWorkspace = state.timetableWorkspace || {};
  const selectedSemesterId = timetableWorkspace.selectedSemesterId || state.timetable?.selectedSemesterId
    || timetableSemesters[0]?.id || null;
  const selectedPlanId = timetableWorkspace.selectedPlanId || timetablePlans[0]?.id || null;
  const currentWeek = Number.isInteger(Number(timetableWorkspace.currentWeek)) ? Number(timetableWorkspace.currentWeek) : 1;
  delete state.timetableWorkspace;
  state.timetable = {
    selectedSemesterId,
    selectedPlanId,
    currentWeek,
    semesters: timetableSemesters,
    courses: timetableCourses,
    plans: timetablePlans,
  };
  for (const [nodeId, history] of Object.entries(historyByNode)) {
    if (state.skillProgress[nodeId]) {
      state.skillProgress[nodeId].history = history
        .sort((a, b) => (a.position || 0) - (b.position || 0))
        .map(({ nodeId: _nodeId, skillProgressId: _progressId, position: _position, ...entry }) => entry);
    }
  }
  return normalizeState(state, defaults, now);
}



