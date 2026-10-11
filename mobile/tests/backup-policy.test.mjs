import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackupDocument, validateBackup, shouldCreateDailyBackup, backupFileName } from '../src/backup-policy.mjs';

test('creates and validates an application backup document', () => {
  const state = { version: 2, goals: { dailyHours: 4, dailyTasks: 3 }, streak: { count: 0 }, tasks: [], sessions: [] };
  const doc = createBackupDocument(state, '2026-09-02T00:00:00.000Z');
  assert.equal(doc.appId, 'com.mindstellar.study');
  assert.equal(validateBackup(doc).valid, true);
  assert.equal(validateBackup({ ...doc, appId: 'other.app' }).valid, false);
});

test('rejects malformed backups without accepting partial state', () => {
  assert.equal(validateBackup(null).valid, false);
  assert.equal(validateBackup({ appId: 'com.mindstellar.study', schemaVersion: 1, state: { tasks: {} } }).valid, false);
  assert.equal(validateBackup({ version: 2, goals: {}, streak: {}, tasks: [], sessions: [] }).valid, true);
});

test('creates one automatic backup per local calendar date', () => {
  assert.equal(shouldCreateDailyBackup(null, '2026-09-02'), true);
  assert.equal(shouldCreateDailyBackup('2026-09-01', '2026-09-02'), true);
  assert.equal(shouldCreateDailyBackup('2026-09-02', '2026-09-02'), false);
  assert.equal(backupFileName('2026-09-02', 'before-import'), 'mindstellar-2026-09-02-before-import.json');
});

