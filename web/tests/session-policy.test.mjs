import test from 'node:test';
import assert from 'node:assert/strict';
import { editCompletedSession } from '../modules/session-policy.mjs';

const NOW = '2026-09-07T00:00:00.000Z';
const sessions = [{
  id: 'session-1',
  taskId: 'english',
  log: '误选了课程',
  focus: 2,
  createdAt: '2026-09-06T01:00:00.000Z',
  updatedAt: '2026-09-06T01:00:00.000Z',
}];

test('editing a completed session changes task, log and focus while preserving identity', () => {
  const result = editCompletedSession(sessions, 'session-1', {
    taskId: 'physics',
    log: '改为大学物理',
    focus: 4,
  }, NOW);

  assert.equal(result[0].id, 'session-1');
  assert.equal(result[0].taskId, 'physics');
  assert.equal(result[0].log, '改为大学物理');
  assert.equal(result[0].focus, 4);
  assert.equal(result[0].createdAt, sessions[0].createdAt);
  assert.equal(result[0].updatedAt, NOW);
  assert.equal(sessions[0].taskId, 'english');
});

test('editing a completed session rejects an unknown id or invalid focus', () => {
  assert.throws(() => editCompletedSession(sessions, 'missing', { focus: 3 }, NOW), /记录|session/i);
  assert.throws(() => editCompletedSession(sessions, 'session-1', { focus: 6 }, NOW), /专注|focus/i);
});
