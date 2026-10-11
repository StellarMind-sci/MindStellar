import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackupService } from '../src/backup-service.mjs';

const state = { version: 2, goals: { dailyHours: 4, dailyTasks: 3 }, streak: { count: 0 }, tasks: [], sessions: [] };
const imported = { version: 2, goals: { dailyHours: 6, dailyTasks: 4 }, streak: { count: 2 }, tasks: [], sessions: [] };

function fixture() {
  const events = [];
  const meta = new Map();
  const repository = {
    async flush() { events.push('flush'); },
    async loadState() { events.push('load'); return state; },
    async getMeta(key) { events.push(`get:${key}`); return meta.get(key); },
    async setMeta(key, value) { events.push(`set:${key}`); meta.set(key, value); },
    async replaceState(value) { events.push('replace'); return value; }
  };
  const filesystem = {
    async writeFile(options) { events.push(`write:${options.path}`); return { uri: `file://${options.path}` }; },
    async getUri(options) { events.push(`uri:${options.path}`); return { uri: `file://${options.path}` }; }
  };
  const share = { async share(options) { events.push(`share:${options.url}`); } };
  return { events, repository, filesystem, share };
}

test('creates at most one daily backup for the same date', async () => {
  const f = fixture();
  const service = createBackupService({ ...f, now: () => '2026-09-02T12:00:00.000Z', today: () => '2026-09-02' });
  const first = await service.ensureDailyBackup();
  const second = await service.ensureDailyBackup();
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(f.events.filter(x => x.startsWith('write:')).length, 1);
});

test('exports current state through filesystem and share', async () => {
  const f = fixture();
  const service = createBackupService({ ...f, now: () => '2026-09-02T12:00:00.000Z', today: () => '2026-09-02' });
  await service.exportBackup();
  assert.ok(f.events.some(x => x.startsWith('write:')));
  assert.ok(f.events.some(x => x.startsWith('share:')));
});

test('rejects malformed import before touching current data', async () => {
  const f = fixture();
  const service = createBackupService({ ...f, now: () => '2026-09-02T12:00:00.000Z', today: () => '2026-09-02', confirmImport: async () => true });
  await assert.rejects(() => service.importBackup('{"tasks":{}}'), /格式/);
  assert.equal(f.events.includes('replace'), false);
  assert.equal(f.events.some(x => x.startsWith('write:')), false);
});

test('creates a current backup before replacing data on valid import', async () => {
  const f = fixture();
  const service = createBackupService({ ...f, now: () => '2026-09-02T12:00:00.000Z', today: () => '2026-09-02', confirmImport: async () => true });
  await service.importBackup(JSON.stringify({ appId: 'com.mindstellar.study', appName: 'MindStellar', schemaVersion: 1, exportedAt: '2026-09-02T00:00:00.000Z', state: imported }));
  assert.ok(f.events.indexOf('replace') > f.events.findIndex(x => x.startsWith('write:')));
});

