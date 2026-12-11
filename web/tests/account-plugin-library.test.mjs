import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountPluginLibrary} from '../modules/account-plugin-library.mjs';
import {requestPluginLibrary} from '../modules/account-plugin-repository.mjs';

function account(request) {
  let owner = 'alpha';
  const observers = new Set();
  const getState = () => ({status: owner ? 'signed-in' : 'signed-out', user: owner ? {id: owner} : null});
  return {
    getState, pluginLibraryRequest: request,
    subscribe(fn) { observers.add(fn); return () => observers.delete(fn); },
    switch(id) { owner = id; for (const fn of observers) fn(getState()); }
  };
}
function pause() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const entry = {id:'ai-advisor', name:'AI 顾问', kind:'official', enabled:false};

test('switch or logout clears rows and queued writes before an old account read can resolve', async () => {
  const pending = pause(), calls = [];
  const manager = account(async (owner, action) => {
    calls.push([owner, action]);
    if (owner === 'alpha' && action === 'list') return pending.promise;
    return {items: [], autoRestore: false};
  });
  const library = createAccountPluginLibrary();
  const release = library.bind(manager, null);
  const write = library.add(entry);
  manager.switch('beta');
  await assert.rejects(write, /当前登录账号/);
  await tick();
  pending.resolve({items:[entry], autoRestore:true});
  await tick();
  assert.deepEqual(library.getSnapshot().items, []);
  assert.equal(library.getSnapshot().owner, 'beta');
  assert.equal(library.getSnapshot().autoRestore, false);
  assert(!calls.some(([, action]) => action === 'add'));
  manager.switch(null);
  assert.equal(library.getSnapshot().status, 'signed-out');
  release();
  assert.equal(library.getSnapshot().supported, false);
});

test('only portable fields are sent and failure prevents auto restore until retry succeeds', async () => {
  let fields, offline = false;
  const manager = account(async (_id, action, data) => {
    if (offline) throw Error('network failure');
    if (action === 'add') fields = data;
    return {items: fields ? [fields] : [], autoRestore: true};
  });
  const library = createAccountPluginLibrary();
  library.bind(manager, null);
  await library.add({...entry, grants: ['tabs'], package: 'unused', session:'unused'});
  assert.deepEqual(fields, entry);
  offline = true;
  await library.refresh();
  assert.equal(library.getSnapshot().status, 'error');
  assert.equal(library.getSnapshot().autoRestore, false);
  await assert.rejects(library.setDefaultEnabled(entry.id, true), /检查网络/);
  offline = false;
  assert.equal((await library.refresh()).status, 'ready');
  assert.equal(library.getSnapshot().autoRestore, true);
  assert.equal(library.getSnapshot().items[0].enabled, false);
});

test('repository never queries a database under a different SDK session', async () => {
  const client = {auth: {getSession: async () => ({data: {session: {user: {id:'beta'}}}})}};
  await assert.rejects(requestPluginLibrary(client, 'alpha', 'list', {}, () => {}), /重新选择账号/);
});
