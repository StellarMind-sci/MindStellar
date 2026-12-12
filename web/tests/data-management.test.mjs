import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { startChrome } from './helpers/chrome-browser.mjs';

const moduleURL = new URL('../modules/data-management.mjs', import.meta.url);
const M = existsSync(moduleURL) ? await import(moduleURL.href) : {};
const state = (title = '现有任务') => ({
  version: 2, goals: { dailyHours: 4, dailyTasks: 3 }, tasks: [{ title }],
  sessions: [], events: [], timetable: { plans: [], semesters: [], courses: [] },
});
class MemoryStorage {
  values = new Map();
  failWrites = false;
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) {
    if (this.failWrites) throw new Error('quota exceeded');
    this.values.set(key, String(value));
  }
}
function setup(overrides = {}) {
  assert.equal(typeof M.createDataManagementService, 'function', 'real backup service is exported');
  const storage = new MemoryStorage();
  let current = state(), day = '2026-10-06';
  const messages = [], files = [];
  const api = {
    getState: () => current,
    getDefaults: () => ({ ...state(), settings: { theme: 'light', sound: false } }),
    replace: async next => { current = structuredClone(next); },
    today: () => day, toast: message => messages.push(message),
    saveFile: async file => { files.push(file); return { status: 'downloaded' }; },
    shareFile: async file => { files.push(file); return { status: 'shared' }; },
    ...overrides,
  };
  const service = M.createDataManagementService(api, { storage });
  return { service, storage, api, messages, files, nextDay: value => { day = value; } };
}

test('initialization exposes render without touching application state', () => {
  assert.equal(typeof M.initializeDataManagement, 'function');
  const s = setup();
  const original = JSON.stringify(s.api.getState());
  const ui = M.initializeDataManagement(s.api);
  for (const key of ['render', 'exportBackup', 'openImport', 'checkAutomaticBackup']) assert.equal(typeof ui[key], 'function');
  assert.equal(JSON.stringify(s.api.getState()), original);
  assert.equal(s.storage.values.size, 0);
});
test('manual backup keeps the existing raw whole-state format and awaits save', async () => {
  let resolve;
  const s = setup({ saveFile: file => { s.files.push(file); return new Promise(r => { resolve = r; }); } });
  const pending = s.service.exportBackup();
  assert.equal(s.messages.length, 0);
  assert.deepEqual(JSON.parse(await s.files[0].blob.text()), state());
  assert.equal(s.files[0].filename, 'mindstellar-backup-2026-10-06.json');
  resolve({ status: 'downloaded' });
  assert.equal((await pending).status, 'downloaded');
  assert.match(s.messages.at(-1), /请求.*下载/);
  assert.equal(s.storage.values.size, 0);
});
test('cancelled, failed and unconfirmed saves never claim success; sharing is generic', async () => {
  for (const result of [{ status: 'cancelled' }, { status: 'failed' }, undefined]) {
    const s = setup({ saveFile: async () => result });
    await s.service.exportBackup();
    assert.doesNotMatch(s.messages.join(''), /已保存|备份成功|已下载/);
  }
  const s = setup();
  assert.equal((await s.service.shareBackup()).status, 'shared');
  assert.deepEqual(Object.keys(s.files[0]).sort(), ['blob', 'filename']);
  assert.match(s.messages.at(-1), /系统分享/);
});
test('preview validates legacy whole backups without mutating data and directs plans to timetable', () => {
  const s = setup();
  const legacy = { ...state('旧版任务'), version: 1, settings: { sound: true } };
  const preview = s.service.previewBackup(JSON.stringify(legacy));
  assert.equal(preview.summary.tasks, 1);
  assert.equal(preview.summary.sessions, 0);
  assert.equal(s.api.getState().tasks[0].title, '现有任务');
  assert.equal(s.storage.values.size, 0);
  assert.throws(() => s.service.previewBackup(JSON.stringify({ name: '计划', cards: [] })), /课表|时间表/);
  assert.throws(() => s.service.previewBackup(JSON.stringify({ ...state(), tasks: [null] })), /格式/);
  assert.throws(() => s.service.previewBackup('{bad'));
});
test('restore writes guard from latest state first, fills missing defaults and awaits transactional replace', async () => {
  const s = setup();
  const source = JSON.stringify({ ...state('恢复任务'), settings: { sound: true } });
  s.service.previewBackup(source);
  s.api.getState().events.push({ id: 'new', title: '预览后新事务', date: '2026-10-06' });
  const replace = s.api.replace;
  s.api.replace = async next => {
    assert.equal(s.service.getGuard().data.events[0].id, 'new');
    await replace(next);
  };
  await s.service.restoreBackup(source);
  assert.equal(s.api.getState().tasks[0].title, '恢复任务');
  assert.deepEqual(s.api.getState().settings, { theme: 'light', sound: true });
  assert.equal(s.service.getGuard().data.tasks[0].title, '现有任务');
  await s.service.exportGuard();
  assert.equal(JSON.parse(await s.files[0].blob.text()).events[0].id, 'new');
});
test('guard write failure aborts restore and transactional persist failure preserves old state and guard', async () => {
  const s = setup();
  s.storage.failWrites = true;
  await assert.rejects(s.service.restoreBackup(JSON.stringify(state('新任务'))), /保护副本.*未更改/);
  assert.equal(s.api.getState().tasks[0].title, '现有任务');
  s.storage.failWrites = false;
  s.api.replace = async () => { throw new Error('persist failed'); };
  await assert.rejects(s.service.restoreBackup(JSON.stringify(state('新任务'))), /persist/);
  assert.equal(s.api.getState().tasks[0].title, '现有任务');
  assert.equal(s.service.getGuard().data.tasks[0].title, '现有任务');
  assert.doesNotMatch(s.messages.join(''), /恢复成功/);
});
test('concurrent restores cannot overwrite the guard while persistence is pending', async () => {
  let resolve;
  const s = setup({ replace: () => new Promise(r => { resolve = r; }) });
  const pending = s.service.restoreBackup(JSON.stringify(state('一')));
  await assert.rejects(s.service.restoreBackup(JSON.stringify(state('二'))), /进行中/);
  resolve(); await pending;
});
test('automatic snapshots are opt-in and only one per local day, including across service reloads', async () => {
  const s = setup();
  assert.equal((await s.service.checkAutomaticBackup()).status, 'disabled');
  assert.equal(s.storage.values.size, 0);
  s.service.setAutomaticBackupEnabled(true);
  assert.equal((await s.service.checkAutomaticBackup()).status, 'created');
  s.api.getState().tasks.push({ title: '晚些任务' });
  assert.equal((await s.service.checkAutomaticBackup()).status, 'exists');
  const reloaded = M.createDataManagementService(s.api, { storage: s.storage });
  assert.equal((await reloaded.checkAutomaticBackup()).status, 'exists');
  assert.equal(reloaded.getStatus().snapshots[0].data.tasks.length, 1);
  s.nextDay('2026-10-07');
  await reloaded.checkAutomaticBackup();
  assert.equal(reloaded.getStatus().snapshots.length, 2);
  s.service.setAutomaticBackupEnabled(false);
  s.nextDay('2026-10-08');
  assert.equal((await s.service.checkAutomaticBackup()).status, 'disabled');
  assert.equal(s.service.getStatus().snapshots.length, 2);
});
test('retains latest seven with a single atomic write; quota failure never removes old good snapshots', async () => {
  const s = setup();
  s.service.setAutomaticBackupEnabled(true);
  for (let day = 1; day <= 7; day++) { s.nextDay('2026-10-0' + day); await s.service.checkAutomaticBackup(); }
  const before = [...s.storage.values];
  s.nextDay('2026-10-08'); s.storage.failWrites = true;
  await assert.rejects(s.service.checkAutomaticBackup(), /quota/);
  assert.deepEqual([...s.storage.values], before);
  s.storage.failWrites = false;
  await s.service.checkAutomaticBackup();
  const snapshots = s.service.getStatus().snapshots;
  assert.equal(snapshots.length, 7);
  assert.equal(snapshots[0].date, '2026-10-08');
  assert.equal(snapshots.at(-1).date, '2026-10-02');
  await s.service.exportSnapshot(snapshots[0].date);
  assert.deepEqual(JSON.parse(await s.files[0].blob.text()), state());
  assert.equal(s.api.getState().automaticBackups, undefined);
});
test('corrupted storage is reported without replacement or eviction; denied access is visible', async () => {
  const s = setup();
  s.storage.setItem(M.AUTOMATIC_BACKUP_KEY, '{corrupt');
  assert.throws(() => s.service.getStatus(), /损坏|读取/);
  await assert.rejects(s.service.checkAutomaticBackup());
  assert.equal(s.storage.getItem(M.AUTOMATIC_BACKUP_KEY), '{corrupt');
  const unavailable = M.createDataManagementService(s.api, { storage: () => { throw new Error('denied'); } });
  assert.throws(() => unavailable.getStatus(), /denied/);
});
test('native mode blocks browser auto snapshots without touching local storage or native state', async () => {
  const s = setup({ isNative: () => true });
  assert.equal((await s.service.checkAutomaticBackup()).status, 'native');
  assert.throws(() => s.service.setAutomaticBackupEnabled(true), /原生/);
  assert.equal(s.storage.values.size, 0);
  await s.service.exportBackup();
  assert.deepEqual(JSON.parse(await s.files[0].blob.text()), state());
});

test('literal null archive is corruption, not permission to overwrite stored records', async () => {
  const s = setup();
  s.storage.setItem(M.AUTOMATIC_BACKUP_KEY, 'null');
  assert.throws(() => s.service.setAutomaticBackupEnabled(true), /损坏/);
  await assert.rejects(s.service.checkAutomaticBackup(), /损坏/);
  assert.equal(s.storage.getItem(M.AUTOMATIC_BACKUP_KEY), 'null');
});

test('backup file over 30 MB is rejected before text read; exactly 30 MB remains importable', { timeout: 60000 }, async () => {
  const bundle = await build({ entryPoints: [fileURLToPath(moduleURL)], bundle: true, write: false, format: 'iife', globalName: 'DataManagement', platform: 'browser' });
  const b = await startChrome();
  try {
    await b.call('Emulation.setScriptExecutionDisabled', { value: true });
    await b.call('Page.navigate', { url: new URL('../知星MindStellar-v1.0.html', import.meta.url).href });
    await b.waitFor('document.readyState === "complete"');
    await b.call('Emulation.setScriptExecutionDisabled', { value: false });
    await b.run(bundle.outputFiles[0].text);
    await b.run(`document.body.innerHTML='';localStorage.clear();
      window.qaState=${JSON.stringify(state())};window.qaReads=0;
      const originalText=File.prototype.text;
      File.prototype.text=function(){qaReads++;return originalText.call(this)};
      window.qaSelect=file=>{const input=document.querySelector('[data-dm-file]');const transfer=new DataTransfer();transfer.items.add(file);input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))};
      DataManagement.initializeDataManagement({getState:()=>qaState,today:()=> '2026-10-06'}).openImport();
      qaSelect(new File([JSON.stringify(qaState)],'valid.json'));`);
    await b.waitFor('!!document.querySelector("[data-dm-action=restore]")');
    await b.run(`qaReads=0;qaSelect(new File([new Uint8Array(30*1024*1024+1)],'too-large.json'))`);
    assert.equal(await b.run('qaReads'), 0, 'oversized file must not be read into memory');
    assert.match(await b.run('document.querySelector("[data-dm-import-status]").textContent'), /30\s*MB/);
    assert.equal(await b.run('!!document.querySelector("[data-dm-action=restore]")'), false, 'oversized selection invalidates the old restore preview');
    assert.equal(await b.run('qaState.tasks[0].title'), '现有任务');
    assert.equal(await b.run('localStorage.length'), 0);
    await b.run(`const json=JSON.stringify(qaState);qaSelect(new File([json,' '.repeat(30*1024*1024-new Blob([json]).size)],'at-limit.json'))`);
    await b.waitFor('!!document.querySelector("[data-dm-action=restore]")');
    assert.equal(await b.run('qaReads'), 1, 'file exactly at the existing limit is read and validated');
    assert.equal(await b.run('qaState.tasks[0].title'), '现有任务');
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('real DOM panel: opt-in, preview, second confirmation, failed persistence, save, mobile layout', { timeout: 60000 }, async () => {
  assert.equal(typeof M.initializeDataManagement, 'function');
  const bundle = await build({ entryPoints: [fileURLToPath(moduleURL)], bundle: true, write: false, format: 'iife', globalName: 'DataManagement', platform: 'browser' });
  const b = await startChrome();
  try {
    // Keep real document styles/file-origin storage, but do not execute unrelated
    // application runtimes being edited by the integration owner.
    await b.call('Emulation.setScriptExecutionDisabled', { value: true });
    await b.call('Page.navigate', { url: new URL('../知星MindStellar-v1.0.html', import.meta.url).href });
    await b.waitFor('document.readyState === "complete"');
    await b.call('Emulation.setScriptExecutionDisabled', { value: false });
    await b.run(bundle.outputFiles[0].text);
    await b.run(`document.body.innerHTML='<main id="qa-host"></main>'; localStorage.clear();
      window.qaState=${JSON.stringify(state())}; window.qaMessages=[]; window.qaSaved=[]; window.qaPersistFail=false; window.qaDay='2026-10-06';
      window.qaAPI={getState:()=>qaState,getDefaults:()=>({}),today:()=> qaDay,
        toast:m=>qaMessages.push(m),icon:()=>'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/></svg>',
        escape:v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
        replace:async next=>{if(qaPersistFail)throw new Error('persist failed');qaState=structuredClone(next)},
        saveFile:async f=>{qaSaved.push({text:await f.blob.text(),name:f.filename});return {status:'downloaded'}},
        shareFile:async()=>({status:'cancelled'})};
      window.qaUI=DataManagement.initializeDataManagement(qaAPI); qaUI.render(document.querySelector('#qa-host'));`);
    assert.match(await b.run('document.querySelector("#qa-host").textContent'), /关闭.*不会|页面关闭/);
    assert.equal(await b.run('document.querySelector("[data-dm-auto]").checked'), false);
    await b.click('[data-dm-auto]');
    await b.waitFor('document.querySelectorAll("[data-dm-snapshot]").length === 1');
    await b.click('[data-dm-action=export]');
    await b.waitFor('qaSaved.length === 1');
    assert.equal(JSON.parse(await b.run('qaSaved[0].text')).tasks[0].title, '现有任务');
    await b.click('[data-dm-action=import]');
    const upload = async value => b.run(`(()=>{const input=document.querySelector('[data-dm-file]');const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(value)}],'backup.json',{type:'application/json'}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await upload(JSON.stringify({ name: '仅计划', cards: [] }));
    await b.waitFor('document.querySelector("[data-dm-import-status]").textContent.includes("课表")');
    assert.equal(await b.run('!!document.querySelector("[data-dm-action=restore]")'), false);
    await upload(JSON.stringify(state('导入任务')));
    await b.waitFor('!!document.querySelector("[data-dm-action=restore]")');
    assert.equal(await b.run('qaState.tasks[0].title'), '现有任务');
    await b.click('[data-dm-action=restore]');
    assert.equal(await b.run('qaState.tasks[0].title'), '现有任务');
    await b.click('[data-dm-action=cancel-confirm]');
    assert.equal(await b.run('qaState.tasks[0].title'), '现有任务');
    await b.click('[data-dm-action=restore]');
    await b.run('qaPersistFail=true');
    await b.click('[data-dm-action=confirm-restore]');
    await b.waitFor('document.querySelector("[data-dm-import-status]").textContent.includes("persist failed")');
    assert.equal(await b.run('qaState.tasks[0].title'), '现有任务');
    await b.run('qaPersistFail=false');
    await b.click('[data-dm-action=restore]');
    await b.click('[data-dm-action=confirm-restore]');
    await b.waitFor('qaState.tasks[0].title === "导入任务"');
    await b.click('[data-dm-action=guard-export]');
    await b.waitFor('qaSaved.length === 2');
    assert.equal(JSON.parse(await b.run('qaSaved[1].text')).tasks[0].title, '现有任务');
    await b.run('qaUI.render(document.querySelector("#qa-host"));qaUI.render(document.querySelector("#qa-host"))');
    assert.equal(await b.run('document.querySelectorAll("style[data-mindstellar-data-management]").length'), 1);
    await b.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.equal(await b.run('document.documentElement.scrollWidth <= innerWidth'), true);
    await b.click('[data-dm-action=snapshot-preview]');
    assert.equal(await b.run('!!document.querySelector("[data-dm-action=restore]")'), true);
    await b.click('[data-dm-action=close]');
    await b.run('qaDay="2026-10-07";window.dispatchEvent(new Event("focus"))');
    await b.waitFor('document.querySelectorAll("[data-dm-snapshot]").length === 2');
    await b.run('qaDay="2026-10-08";DataManagement.initializeDataManagement({...qaAPI})');
    await b.waitFor('JSON.parse(localStorage.getItem(DataManagement.AUTOMATIC_BACKUP_KEY)).snapshots.length === 3');
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});
