import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startChrome } from './helpers/chrome-browser.mjs';

const moduleURL = new URL('../modules/health-experience.mjs', import.meta.url);
const health = await import(moduleURL.href).catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url === moduleURL.href) return {};
  throw error;
});
function feature(name) {
  assert.equal(typeof health[name], 'function', `${name} must implement the health contract`);
  return health[name];
}
const sleep = { date: '2026-10-06', bedtime: '23:30', wakeup: '07:00', quality: 'good' };
const exercise = { date: '2026-10-06', type: '散步', duration: 30, intensity: 'low', note: '公园' };
const state = () => ({ sleepRecords: [], exerciseRecords: [], sp: 10, spHistory: [], tasks: [{ id: 'keep' }] });

test('sleep duration handles midnight, after-midnight and evening same-day sleep', () => {
  const duration = feature('calculateSleepDuration');
  for (const [bed, wake, hours] of [['23:30', '07:00', 7.5], ['02:15', '08:45', 6.5], ['18:00', '22:00', 4], ['17:00', '01:00', 8]]) {
    assert.equal(duration(bed, wake), hours);
  }
  for (const pair of [['24:00', '07:00'], ['1:3', '07:00'], ['07:00', '07:00'], ['08:00', '07:00']]) {
    assert.throws(() => duration(...pair));
  }
});

test('record validation rejects impossible dates, invalid enums and duration coercion', () => {
  const validateSleep = feature('validateSleepRecord');
  const validateExercise = feature('validateExerciseRecord');
  assert.equal(validateSleep(sleep).durationHr, 7.5);
  assert.equal(validateSleep({ ...sleep, date: '2024-02-29' }).date, '2024-02-29');
  for (const date of ['', '2026-02-29', '2026-04-31', '26-10-06']) {
    assert.throws(() => validateSleep({ ...sleep, date }));
    assert.throws(() => validateExercise({ ...exercise, date }));
  }
  assert.throws(() => validateSleep({ ...sleep, quality: 'excellent' }));
  for (const duration of [0, -1, 601, 1.5, NaN, Infinity, '', '30min', null, true]) {
    assert.throws(() => validateExercise({ ...exercise, duration }));
  }
  assert.throws(() => validateExercise({ ...exercise, type: ' ' }));
  assert.throws(() => validateExercise({ ...exercise, intensity: 'extreme' }));
  assert.deepEqual(validateExercise({ ...exercise, type: ' 散步 ', duration: '30', note: ' 公园 ' }), exercise);
});

test('sleep create and explicit edit preserve identity and reject date conflicts without mutation', () => {
  const upsert = feature('upsertSleepRecord');
  const s = state();
  upsert(s, sleep, { id: 's1' });
  s.sleepRecords[0].legacy = 'retained';
  const before = structuredClone(s);
  assert.throws(() => upsert(s, sleep, { id: 's2' }), /已有|编辑/);
  assert.deepEqual(s, before);
  upsert(s, { ...sleep, wakeup: '08:00' }, { editId: 's1' });
  assert.deepEqual(s.sleepRecords[0], { ...sleep, id: 's1', wakeup: '08:00', durationHr: 8.5, legacy: 'retained' });
  upsert(s, { ...sleep, date: '2026-10-05' }, { id: 's2' });
  assert.throws(() => upsert(s, sleep, { editId: 's2' }));
  assert.throws(() => upsert(s, sleep, { editId: 'missing' }));
  assert.equal(s.sp, 10);
  assert.deepEqual(s.tasks, [{ id: 'keep' }]);
});

test('exercise create awards two SP atomically once, edits preserve legacy fields, history capped at 200', () => {
  const upsert = feature('upsertExerciseRecord');
  const s = state();
  s.spHistory = Array.from({ length: 200 }, (_, i) => ({ reason: `old${i}`, delta: 1 }));
  upsert(s, exercise, { id: 'e1', now: '2026-10-06T04:00:00.000Z' });
  assert.equal(s.sp, 12);
  assert.equal(s.spHistory.length, 200);
  assert.deepEqual(s.spHistory.at(-1), { date: '2026-10-06T04:00:00.000Z', delta: 2, reason: '锻炼 散步 30min', balance: 12 });
  s.exerciseRecords[0].legacy = 1;
  upsert(s, { ...exercise, duration: 60 }, { editId: 'e1' });
  assert.equal(s.exerciseRecords[0].duration, 60);
  assert.equal(s.exerciseRecords[0].legacy, 1);
  assert.equal(s.sp, 12);
  assert.equal(s.spHistory.length, 200);
  const before = structuredClone(s);
  assert.throws(() => upsert(s, exercise, { id: 'e1' }));
  assert.throws(() => upsert(s, { ...exercise, duration: -1 }, { id: 'e2' }));
  assert.throws(() => upsert(s, exercise, { editId: 'missing' }));
  assert.deepEqual(s, before);
});

test('delete changes only the requested record and never rewrites earned SP', () => {
  const remove = feature('deleteHealthRecord');
  const s = state();
  s.sleepRecords = [{ ...sleep, id: 's1', durationHr: 7.5 }];
  s.exerciseRecords = [{ ...exercise, id: 'e1' }, { ...exercise, id: 'e2' }];
  remove(s, 'exercise', 'e1');
  assert.deepEqual(s.exerciseRecords.map(r => r.id), ['e2']);
  assert.equal(s.sleepRecords.length, 1);
  assert.equal(s.sp, 10);
  remove(s, 'sleep', 's1');
  assert.equal(s.sleepRecords.length, 0);
  assert.throws(() => remove(s, 'exercise', 'missing'));
  assert.throws(() => remove(s, 'tasks', 'keep'));
  assert.equal(s.tasks.length, 1);
});

test('seven-day model excludes outside dates and distinguishes unrecorded days from zero', () => {
  const summary = feature('buildHealthSummary');
  const s = state();
  const before = structuredClone(s);
  const empty = summary(s, '2026-01-03');
  assert.deepEqual(empty.days.map(d => d.date), ['2025-12-28', '2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02', '2026-01-03']);
  assert.ok(empty.days.every(d => d.sleepHours === null && d.exerciseMinutes === null));
  assert.equal(empty.averageSleepHours, null);
  assert.deepEqual(s, before);
  s.sleepRecords = [{ ...sleep, id: 's', durationHr: 7.5 }, { ...sleep, date: '2026-09-01', durationHr: 12 }];
  s.exerciseRecords = [{ ...exercise, id: 'e' }, { ...exercise, duration: 45 }, { ...exercise, date: '2026-10-07', duration: 100 }];
  const result = summary(s, '2026-10-06');
  assert.equal(result.days.at(-1).sleepHours, 7.5);
  assert.equal(result.days.at(-1).exerciseMinutes, 75);
  assert.equal(result.averageSleepHours, 7.5);
  assert.equal(result.exerciseMinutes, 75);
  assert.equal(result.exerciseCount, 2);
  assert.equal(result.sleepCount, 1);
});

test('invalid legacy measurements cannot produce NaN or misleading chart bars', () => {
  const summary = feature('buildHealthSummary');
  const s = state();
  s.sleepRecords = [{ ...sleep, durationHr: 'oops' }, null];
  s.exerciseRecords = [{ ...exercise, duration: -1 }, null];
  const result = summary(s, sleep.date);
  assert.equal(result.days.at(-1).sleepHours, null);
  assert.equal(result.days.at(-1).exerciseMinutes, null);
  assert.equal(result.averageSleepHours, null);
});

async function browserFixture(initial = state()) {
  feature('initializeHealthExperience');
  const source = await readFile(moduleURL, 'utf8');
  const b = await startChrome();
  try {
    // Keep real host styles, layout, and legacy modal IDs. Do not bootstrap unrelated
    // host runtimes: their settings/integration belong to the main integration suite.
    const host = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');
    const { frameTree } = await b.call('Page.getFrameTree');
    // This isolated harness imports an in-memory module, not the production file page.
    // Its empty about:blank origin cannot satisfy the production script-src 'self'.
    const fixtureHost=host.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/gi, '');
    await b.call('Page.setDocumentContent', { frameId: frameTree.frame.id, html: fixtureHost });
    await b.waitFor('!!document.querySelector(".health-shell")');
    await b.run(`(async () => {
      document.querySelectorAll('main.page').forEach(el => el.style.display = 'none');
      document.querySelector('#page-health').style.display = 'block';
      window.hState = ${JSON.stringify(initial)};
      window.hMessages = []; window.hCommits = 0; window.hFail = false; window.hDelay = 0;
      window.hApi = {
        getState: () => window.hState,
        commit: async mutator => {
          window.hCommits++;
          const draft = structuredClone(window.hState);
          mutator(draft);
          if (window.hDelay) await new Promise(resolve => setTimeout(resolve, window.hDelay));
          if (window.hFail) throw new Error('磁盘写入失败');
          window.hState = draft;
        },
        toast: message => window.hMessages.push(message),
        icon: () => '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/></svg>',
        escape: value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
        today: () => '2026-10-06'
      };
      window.hModule = await import(${JSON.stringify('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))});
      window.hController = window.hModule.initializeHealthExperience(window.hApi);
    })()`);
    return b;
  } catch (error) { await b.close(); throw error; }
}
const button = action => `[data-hx-action="${action}"]`;
async function fillForm(b, values) {
  for (const [name, value] of Object.entries(values)) await b.fill(`[data-hx-form] [name="${name}"]`, value);
}
async function saveForm(b) {
  await b.click('[data-hx-form] button[type="submit"]');
  await b.waitFor('!document.querySelector("[data-hx-dialog]").open');
}

test('browser: honest empty states, singleton style, moving shell and repeated initialization', { timeout: 60000 }, async () => {
  const b = await browserFixture();
  try {
    assert.match(await b.run('document.querySelector(".health-shell").textContent'), /今日概览/);
    assert.equal(await b.run('document.querySelectorAll("[data-hx-bar]").length'), 0);
    assert.equal(await b.run('window.hCommits'), 0);
    await b.run(`const mount = document.createElement('section'); mount.id = 'health-test-settings'; document.body.append(mount); mount.append(document.querySelector('.health-shell')); hController.render(); hModule.initializeHealthExperience(hApi).render();`);
    assert.equal(await b.run('document.querySelectorAll("#ms-health-experience-style").length'), 1);
    assert.equal(await b.run('new Set(Array.from(document.querySelectorAll("[id]")).map(el=>el.id)).size === document.querySelectorAll("[id]").length'), true);
    await b.click(button('add-exercise'));
    await fillForm(b, exercise);
    await saveForm(b);
    assert.equal(await b.run('hState.exerciseRecords.length'), 1);
    assert.equal(await b.run('hState.sp'), 12);
    assert.equal(await b.run('hCommits'), 1);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('browser: sleep CRUD, explicit duplicate warning and Escape cancel', { timeout: 60000 }, async () => {
  const b = await browserFixture();
  try {
    await b.click(button('add-sleep')); await fillForm(b, sleep); await saveForm(b);
    assert.equal(await b.run('hState.sleepRecords[0].durationHr'), 7.5);
    await b.click(button('add-sleep')); await fillForm(b, sleep);
    await b.click('[data-hx-form] button[type="submit"]');
    await b.waitFor('document.querySelector("[data-hx-error]").textContent.includes("编辑")');
    assert.equal(await b.run('hState.sleepRecords.length'), 1);
    await b.click(button('cancel'));
    await b.click('[data-hx-kind="sleep"]' + button('edit'));
    await b.fill('[data-hx-form] [name="wakeup"]', '08:00'); await saveForm(b);
    assert.equal(await b.run('hState.sleepRecords[0].durationHr'), 8.5);
    await b.click('[data-hx-kind="sleep"]' + button('delete'));
    await b.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await b.waitFor('!document.querySelector("[data-hx-dialog]").open');
    assert.equal(await b.run('hState.sleepRecords.length'), 1);
    await b.click('[data-hx-kind="sleep"]' + button('delete')); await saveForm(b);
    assert.equal(await b.run('hState.sleepRecords.length'), 0);
    assert.equal(await b.run('hState.sp'), 10);
  } finally { await b.close(); }
});

test('browser: persistence failure keeps input and state; pending double submit awards once; edits and delete do not award', { timeout: 60000 }, async () => {
  const b = await browserFixture();
  try {
    await b.click(button('add-exercise')); await fillForm(b, exercise);
    await b.run('hFail=true'); await b.click('[data-hx-form] button[type="submit"]');
    await b.waitFor('document.querySelector("[data-hx-error]").textContent.includes("失败")');
    assert.equal(await b.run('hState.sp'), 10);
    assert.equal(await b.run('hState.exerciseRecords.length'), 0);
    assert.equal(await b.run('hMessages.length'), 0);
    assert.equal(await b.run('document.querySelector("[data-hx-form] [name=note]").value'), '公园');
    await b.run('hFail=false; hDelay=100; const f=document.querySelector("[data-hx-form]"); f.requestSubmit(); f.dispatchEvent(new Event("submit", {bubbles:true,cancelable:true})); hController.render();');
    await b.waitFor('!document.querySelector("[data-hx-dialog]").open');
    assert.equal(await b.run('hState.sp'), 12);
    assert.equal(await b.run('hState.spHistory.length'), 1);
    await b.click('[data-hx-kind="exercise"]' + button('edit'));
    await b.fill('[data-hx-form] [name="duration"]', '60'); await saveForm(b);
    assert.equal(await b.run('hState.exerciseRecords[0].duration'), 60);
    assert.equal(await b.run('hState.sp'), 12);
    await b.click('[data-hx-kind="exercise"]' + button('delete')); await saveForm(b);
    assert.equal(await b.run('hState.exerciseRecords.length'), 0);
    assert.equal(await b.run('hState.sp'), 12);
    assert.equal(await b.run('hState.spHistory.length'), 1);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('browser: renders stored data safely and charts remain usable on a narrow screen', { timeout: 60000 }, async () => {
  const s = state();
  s.exerciseRecords = [{ ...exercise, id: 'e"bad', type: '<img src=x onerror=window.healthXss=1>', note: '很长的备注'.repeat(60) }];
  s.sleepRecords = [{ ...sleep, id: 's1', durationHr: 7.5 }];
  const b = await browserFixture(s);
  try {
    assert.equal(await b.run('document.querySelectorAll("[data-hx-bar]").length'), 2);
    assert.equal(await b.run('document.querySelectorAll(".health-shell img").length'), 0);
    assert.equal(await b.run('window.healthXss === undefined'), true);
    assert.equal(await b.run('document.querySelectorAll("[data-hx-chart] svg[role=img]").length'), 2);
    await b.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    assert.equal(await b.run('document.querySelector(".health-shell").scrollWidth <= document.querySelector(".health-shell").clientWidth'), true);
    await b.click('[data-hx-kind="exercise"]' + button('edit'));
    assert.equal(await b.run('document.querySelector("[data-hx-form] [name=type]").value'), s.exerciseRecords[0].type);
    assert.equal(await b.run('document.querySelector("[data-hx-dialog]").getBoundingClientRect().width <= 390'), true);
    await b.click(button('cancel'));
    assert.deepEqual(await b.run('hState'), s);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('browser: synchronous commit returns current state, live settings mount restores, render retains draft and sees current data', { timeout: 60000 }, async () => {
  const b = await browserFixture();
  try {
    await b.run(`hApi.commit = mutator => {
      const draft = structuredClone(hState); mutator(draft);
      if (hFail) throw new Error('保存失败');
      hState = draft; hCommits++; hController.render(); return hState;
    };
    const live = document.createElement('section'); live.dataset.liveFunction = 'health';
    document.body.append(live); live.append(document.querySelector('.health-shell'));
    hController.render();`);
    await b.click(button('add-exercise')); await fillForm(b, { ...exercise, note: '保留草稿' });
    await b.run('hState.sp=40; hState.tasks.push({id:"new-task"}); hController.render();');
    assert.equal(await b.run('document.querySelector("[data-hx-form] [name=note]").value'), '保留草稿');
    await saveForm(b);
    assert.equal(await b.run('hState.sp'), 42);
    assert.equal(await b.run('hState.tasks.length'), 2);
    await b.run('document.querySelector("#page-health").append(document.querySelector(".health-shell")); hController.render();');
    await b.click('[data-hx-kind="exercise"]' + button('edit'));
    await b.fill('[data-hx-form] [name="duration"]', '45'); await saveForm(b);
    assert.equal(await b.run('hState.exerciseRecords[0].duration'), 45);
    assert.equal(await b.run('hCommits'), 2);
    assert.equal(await b.run('hState.spHistory.length'), 1);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});
