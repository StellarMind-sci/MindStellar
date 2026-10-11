import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeState, stateToRows, rowsToState } from '../src/state-codec.mjs';

const NOW = '2026-09-02T00:00:00.000Z';
const NEXT = '2026-09-02T01:00:00.000Z';
const defaults = {
  version: 2,
  goals: { dailyHours: 4, dailyTasks: 3 },
  streak: { count: 0, lastActiveDate: null, protectedDates: [], repairedDates: [] },
  tasks: [], sessions: [], spHistory: [], skillProgress: {}, events: [],
  sleepRecords: [], exerciseRecords: [], keyDates: [], dayRecords: {},
  weeklyExtensionCount: {}, promptTemplates: [], activePromptTemplateId: 'default',
  settings: { voiceEnabled: true }
};

test('normalizes every persisted record with stable id and timestamps', () => {
  const input = {
    ...defaults,
    tasks: [{ title: '物理', subject: '其他', completed: false }],
    sessions: [{ id: 'session-1', startAt: NOW, endAt: NEXT, durationSec: 1500, mode: 'focus25', taskId: null, log: '力学', focus: 4, createdAt: NOW }],
    skillProgress: { physics: { hoursAccumulated: 1, spInjected: 0, history: [{ date: NOW, hours: 1, source: 'pomodoro' }] } },
    dayRecords: { '2026-09-02': { systemScore: 88 } },
    weeklyExtensionCount: { '2026-W36': 2 }
  };
  const state = normalizeState(input, defaults, NOW);
  assert.equal(state.tasks[0].id, 'legacy-tasks-0');
  assert.equal(state.tasks[0].createdAt, NOW);
  assert.equal(state.tasks[0].updatedAt, NOW);
  assert.equal(state.sessions[0].id, 'session-1');
  assert.equal(state.skillProgress.physics.id, 'physics');
  assert.match(state.skillProgress.physics.history[0].id, /^physics-history-0$/);
  assert.equal(state.dayRecords['2026-09-02'].id, '2026-09-02');
  assert.equal(state.weeklyExtensionCount['2026-W36'], 2);
});

test('round trips the existing front-end state shape through entity rows', () => {
  const input = normalizeState({
    ...defaults,
    goals: { dailyHours: 6, dailyTasks: 5 },
    tasks: [{ id: 'task-1', title: '物理', subject: '数学', completed: true, completedAt: NEXT }],
    skillProgress: { physics: { hoursAccumulated: 2, spInjected: 1, history: [] } },
    weeklyExtensionCount: { '2026-W36': 1 }
  }, defaults, NOW);
  const rows = stateToRows(input, NOW);
  const restored = rowsToState(rows, defaults);
  assert.equal(restored.goals.dailyHours, 6);
  assert.equal(restored.tasks[0].title, '物理');
  assert.equal(restored.skillProgress.physics.spInjected, 1);
  assert.equal(restored.weeklyExtensionCount['2026-W36'], 1);
  assert.equal(restored.tasks[0].createdAt, input.tasks[0].createdAt);
});

test('stamps changed records while preserving createdAt and removes deleted rows', () => {
  const original = normalizeState({ ...defaults, tasks: [{ id: 'task-1', title: '物理' }, { id: 'task-2', title: '英语' }] }, defaults, NOW);
  const before = stateToRows(original, NOW);
  const changed = { ...original, tasks: [{ ...original.tasks[0], title: '大学物理' }] };
  const after = stateToRows(changed, NEXT, before);
  const task = after.entities.find(row => row.collection === 'tasks' && row.id === 'task-1');
  assert.equal(task.createdAt, NOW);
  assert.equal(task.updatedAt, NEXT);
  assert.equal(after.entities.some(row => row.collection === 'tasks' && row.id === 'task-2'), false);
});
