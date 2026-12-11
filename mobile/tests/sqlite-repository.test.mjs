import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepository } from '../src/sqlite-repository.mjs';

const NOW = '2026-09-02T00:00:00.000Z';
const defaults = {
  version: 2,
  goals: { dailyHours: 4, dailyTasks: 3 },
  streak: { count: 0 }, tasks: [], sessions: [], spHistory: [],
  skillProgress: {}, events: [], sleepRecords: [], exerciseRecords: [],
  keyDates: [], dayRecords: {}, weeklyExtensionCount: {}, promptTemplates: [],
  settings: { voiceEnabled: true }
};

class FakeDb {
  constructor() { this.calls = []; this.entityRows = []; this.metaRows = []; }
  async execute(sql) { this.calls.push(['execute', sql]); }
  async query(sql) {
    this.calls.push(['query', sql]);
    return { values: sql.includes('app_meta') ? this.metaRows : this.entityRows };
  }
  async run(sql, values = [], transaction = true) {
    if(this.transactionActive&&transaction)throw new Error('Already in transaction');
    this.calls.push(['run', sql, values, transaction]);
    if (sql.startsWith('DELETE FROM entities')) this.entityRows = [];
    if (sql.startsWith('DELETE FROM app_meta')) this.metaRows = [];
    return { changes: { changes: 1 } };
  }
  async beginTransaction() { this.transactionActive=true;this.calls.push(['begin']); }
  async commitTransaction() { this.transactionActive=false;this.calls.push(['commit']); }
  async rollbackTransaction() { this.transactionActive=false;this.calls.push(['rollback']); }
}

test('initializes SQLite schema and returns default state when empty', async () => {
  const db = new FakeDb();
  const repository = createRepository({ sqlite: db, defaults, now: () => NOW });
  await repository.init();
  const state = await repository.loadState();
  assert.equal(state.goals.dailyHours, 4);
  assert.ok(db.calls.some(([kind, sql]) => kind === 'execute' && sql.includes('CREATE TABLE IF NOT EXISTS entities')));
});

test('serializes immediate saves and writes each snapshot in order', async () => {
  const db = new FakeDb();
  const repository = createRepository({ sqlite: db, defaults, now: () => NOW });
  await repository.init();
  const first = { ...defaults, tasks: [{ id: 'task-1', title: '物理' }] };
  const second = { ...defaults, tasks: [{ id: 'task-1', title: '大学物理' }] };
  await Promise.all([repository.saveState(first), repository.saveState(second)]);
  await repository.flush();
  const runCalls = db.calls.filter(([kind]) => kind === 'run');
  assert.ok(runCalls.some(([, sql, values]) => sql.includes('INSERT OR REPLACE INTO entities') && values.includes('task-1')));
  assert.ok(db.calls.filter(([kind]) => kind === 'begin').length >= 2);
  assert.ok(db.calls.findIndex(([kind]) => kind === 'commit') > db.calls.findIndex(([kind]) => kind === 'begin'));
});

test('replaces the database inside one transaction', async () => {
  const db = new FakeDb();
  const repository = createRepository({ sqlite: db, defaults, now: () => NOW });
  await repository.init();
  await repository.replaceState({ ...defaults, tasks: [{ id: 'new-task', title: '新数据' }] });
  const begin = db.calls.findIndex(([kind]) => kind === 'begin');
  const commit = db.calls.findIndex(([kind]) => kind === 'commit');
  assert.ok(begin >= 0 && commit > begin);
  assert.ok(db.calls.some(([kind, sql]) => kind === 'run' && sql.startsWith('DELETE FROM entities')));
});

test('settings-only native database is not reimported as empty on the next launch',async()=>{
 const db=new FakeDb();db.metaRows=[{id:'settings',key:'settings',value_json:JSON.stringify({voiceEnabled:false}),createdAt:NOW,updatedAt:NOW}];
 const repository=createRepository({sqlite:db,defaults,now:()=>NOW});
 assert.equal(await repository.hasData(),true);
});

test('failed snapshot rolls back without replacing the previous cached state',async()=>{
 const db=new FakeDb(),repository=createRepository({sqlite:db,defaults,now:()=>NOW});
 await repository.saveState({...defaults,tasks:[{id:'kept',title:'已保存'}]});
 const run=db.run.bind(db);db.run=async(...args)=>{if(args[0].startsWith('INSERT'))throw Error('disk full');return run(...args);};
 await assert.rejects(repository.replaceState({...defaults,tasks:[{id:'new',title:'未保存'}]}),/disk full/);
 assert.equal((await repository.loadState()).tasks[0].id,'kept');assert.equal(db.calls.at(-1)[0],'rollback');
});

