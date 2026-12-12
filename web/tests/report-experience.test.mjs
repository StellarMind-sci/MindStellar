import {buildSync} from '../node_modules/esbuild/lib/main.js';
import {fileURLToPath as moduleFilePath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startChrome } from './helpers/chrome-browser.mjs';

const moduleURL = new URL('../modules/report-experience.mjs', import.meta.url);
const report = await import(moduleURL.href).catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});
function fn(name) {
  assert.equal(typeof report[name], 'function', `missing report capability: ${name}`);
  return report[name];
}
const fixture = () => ({
  goals: { dailyHours: 2, dailyTasks: 1 },
  sessions: [
    { id: 'a', mode: 'focus30', startAt: '2026-10-05T09:00:00', durationSec: 3600, taskId: 't', focus: 4, log: '<img src=x onerror=alert(1)>' },
    { id: 'b', mode: 'custom', startAt: '2026-10-06T10:00:00', durationSec: 1800, taskId: 'missing', focus: 2, log: '复习' },
    { id: 'rest', mode: 'break10', startAt: '2026-10-06T10:30:00', durationSec: 600 },
    { id: 'old', mode: 'focus25', startAt: '2026-09-29T09:00:00', durationSec: 1800 },
    { id: 'invalid', mode: 'focus25', startAt: '2026-10-06T11:00:00', durationSec: -120 }
  ],
  tasks: [{ id: 't', title: '线性代数 <script>x</script>', subject: '__proto__', completed: true, completedAt: '2026-10-06T10:00:00' }],
  sleepRecords: [{ date: '2026-10-05', durationHr: 7.5 }, { date: '2026-10-06', durationHr: 8.5 }],
  exerciseRecords: [{ date: '2026-10-06', duration: 30, type: '跑步' }],
  events: [{ date: '2026-10-06', title: '讨论', completed: false, records: [{ text: '<svg onload=alert(1)>' }] }],
  dayRecords: {
    '2026-10-05': { systemScore: 72, aiScore: 0, aiScoreNote: '<b>需要休息</b>' },
    '2026-10-06': { systemScore: 80, aiScore: 90, aiScoreNote: '有进步' },
    '2026-09-29': { aiScore: 100 }
  }
});

async function openReportHarness(state = {}) {
  const b = await startChrome();
  try {
    await b.run(`document.open();document.write('<!doctype html><html><head></head><body></body></html>');document.close();`);
    await b.run(`document.head.innerHTML='<meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box;margin:0;padding:0}</style>';document.body.innerHTML='<select id="report-period"><option value="week">周</option><option value="day">日</option></select><input id="report-anchor" value="2026-10-06"><div id="report-render-area"></div>';`);
    await b.run(`(async()=>{window.reportState=${JSON.stringify(state)};const m=await import(URL.createObjectURL(new Blob([${JSON.stringify(buildSync({entryPoints:[moduleFilePath(new URL('../modules/report-experience.mjs',import.meta.url))],bundle:true,write:false,format:'esm'}).outputFiles[0].text)}],{type:'text/javascript'})));const icons=await import(URL.createObjectURL(new Blob([${JSON.stringify(readFileSync(new URL('../modules/experience-ui.mjs', import.meta.url), 'utf8'))}],{type:'text/javascript'})));window.r=m.initializeReportExperience({getState:()=>reportState,today:()=> '2026-10-06',icon:icons.experienceIcon});r.render()})()`);
    return b;
  } catch (error) { await b.close(); throw error; }
}

test('sleep series retains real daily values and gaps without modifying source records', () => {
  const state = { sleepRecords: [{ date: '2026-10-05', durationHr: 7 }, { date: '2026-10-05', durationHr: 9 }, { date: '2026-10-07', durationHr: 0 }, { date: '2026-10-08', durationHr: null }, { date: '2026-10-09', durationHr: -1 }, { date: '2026-10-04', durationHr: 12 }] };
  const before = JSON.stringify(state);
  const result = fn('aggregateReportRange')(state, { start: '2026-10-05', end: '2026-10-11' });
  assert.deepEqual(result.daily.map(day => day.sleepHours), [8, null, 0, null, null, null, null]);
  assert.equal(JSON.stringify(state), before);
});

test('AI dialog stays centered under the integrated global reset on desktop and mobile', { timeout: 60000 }, async () => {
  const b = await openReportHarness();
  try {
    await b.run('r.openAI()');
    for (const [width, height] of [[1280, 900], [375, 812]]) {
      await b.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
      const box = await b.run('(()=>{const r=document.querySelector("#report-ai-dialog").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,vw:document.documentElement.clientWidth,vh:document.documentElement.clientHeight}})()');
      assert.ok(Math.abs(box.x + box.w / 2 - box.vw / 2) <= 1, `horizontal centering at ${width}: ${JSON.stringify(box)}`);
      assert.ok(Math.abs(box.y + box.h / 2 - box.vh / 2) <= 1, `vertical centering at ${width}: ${JSON.stringify(box)}`);
      assert.ok(box.x >= 0 && box.y >= 0 && box.w <= box.vw && box.h <= box.vh);
    }
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('sleep chart renders only observed dates, breaks gaps, updates ranges and has an honest empty state', { timeout: 60000 }, async () => {
  const b = await openReportHarness({ sleepRecords: [{ date: '2026-10-05', durationHr: 7 }, { date: '2026-10-07', durationHr: 9 }, { date: '2026-09-01', durationHr: 12 }, { date: '2026-10-08', durationHr: null }] });
  try {
    assert.deepEqual(await b.run('[...document.querySelectorAll("[data-report-sleep-trend] circle[data-date]")].map(p=>[p.dataset.date,Number(p.dataset.hours)])'), [['2026-10-05', 7], ['2026-10-07', 9]]);
    assert.equal(await b.run('(document.querySelector("[data-sleep-line]").getAttribute("d").match(/M/g)||[]).length'), 2);
    assert.equal(await b.run('document.querySelector("[data-sleep-line]").getAttribute("d").includes("L")'), false);
    assert.ok(await b.run('Number(document.querySelector("[data-report-sleep-trend] circle[data-date=\\"2026-10-07\\"]").getAttribute("cy"))<Number(document.querySelector("[data-report-sleep-trend] circle[data-date=\\"2026-10-05\\"]").getAttribute("cy"))'));
    await b.fill('#report-period', 'day'); await b.run('r.render()');
    assert.ok(await b.run('document.querySelector("[data-report-sleep-trend]").textContent.includes("暂无睡眠记录")'));
    assert.equal(await b.run('document.querySelectorAll("[data-report-sleep-trend] circle[data-date]").length'), 0);
    await b.fill('#report-anchor', '2026-10-05'); await b.run('r.render()');
    assert.equal(await b.run('document.querySelectorAll("[data-report-sleep-trend] circle[data-date]").length'), 1);
    await b.call('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    assert.ok(await b.run('document.documentElement.scrollWidth<=375'));
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('KPI and section icons use the supplied SVG registry without obscuring text or stretching layout', { timeout: 60000 }, async () => {
  const b = await openReportHarness();
  try {
    assert.equal(await b.run('document.querySelectorAll(".rx-kpi .rx-icon svg.experience-icon").length'), 4);
    assert.ok(await b.run('[...document.querySelectorAll(".rx-panel h3")].every(h=>h.querySelector(".rx-icon svg.experience-icon")&&h.textContent.trim())'));
    assert.ok(await b.run('[...document.querySelectorAll(".rx-icon")].every(icon=>icon.getAttribute("aria-hidden")==="true"&&icon.getBoundingClientRect().width<=32&&icon.querySelector("svg").getBoundingClientRect().width<=24)'));
    assert.ok(await b.run('document.querySelector(".rx-kpis").textContent.includes("学习总时长")'));
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('calendar ranges cross years, Sunday boundaries and leap February correctly', () => {
  const range = fn('getReportRange');
  assert.deepEqual([range('week', '2023-01-01').start, range('week', '2023-01-01').end], ['2022-12-26', '2023-01-01']);
  assert.deepEqual([range('month', '2024-02-29').start, range('month', '2024-02-29').end], ['2024-02-01', '2024-02-29']);
  assert.equal(range('day', '2026-10-06').end, '2026-10-06');
  assert.throws(() => range('day', '2026-02-30'), /date/i);
  assert.throws(() => range('year', '2026-10-06'), /period/i);
});

test('previous month avoids month-end rollover; previous week is adjacent', () => {
  const previous = fn('getPreviousReportRange');
  assert.deepEqual([previous('month', '2024-03-31').start, previous('month', '2024-03-31').end], ['2024-02-01', '2024-02-29']);
  assert.equal(previous('day', '2024-03-01').start, '2024-02-29');
  assert.equal(previous('week', '2026-10-06').end, '2026-10-04');
});

test('aggregation excludes breaks, invalid duration and out-of-range data without mutating state', () => {
  const state = fixture(); const before = JSON.stringify(state);
  const cur = fn('aggregateReportRange')(state, { start: '2026-10-05', end: '2026-10-11' });
  assert.equal(cur.totalMin, 90); assert.equal(cur.totalHours, 1.5);
  assert.equal(cur.sessionCount, 2); assert.equal(cur.avgFocus, 3);
  assert.equal(cur.days.size, 2); assert.equal(cur.tasksDone.length, 1);
  assert.equal(cur.subjectMap.__proto__, 60); assert.equal(cur.subjectMap['未分类'], 30);
  assert.equal(cur.avgSleep, 8); assert.equal(cur.exerciseMinutes, 30);
  assert.equal(cur.events.length, 1); assert.equal(cur.daily.length, 7);
  assert.equal(cur.daily[1].minutes, 30); assert.equal(cur.daily[2].hasLearning, false);
  assert.equal(cur.avgAI, 45); assert.equal(cur.avgSystem, 76);
  assert.equal(cur.annotations[0].note, '<b>需要休息</b>');
  assert.equal(JSON.stringify(state), before);
});

test('timestamp aggregation uses local calendar dates, not UTC string slicing', () => {
  const timestamp = new Date(2026, 9, 6, 0, 15).toISOString();
  const cur = fn('aggregateReportRange')({ sessions: [{ startAt: timestamp, mode: 'focus60', durationSec: 60 }] }, { start: '2026-10-06', end: '2026-10-06' });
  assert.equal(cur.sessionCount, 1);
});

test('score callback supplies unchanged algorithm results for observed days only', () => {
  const calls = [];
  const cur = fn('aggregateReportRange')(fixture(), { start: '2026-10-05', end: '2026-10-11' }, { score: date => { calls.push(date); return date.endsWith('05') ? 12 : 24; } });
  assert.deepEqual(calls, ['2026-10-05', '2026-10-06']);
  assert.equal(cur.avgSystem, 18); assert.equal(cur.avgAI, 45);
});

test('empty and malformed data remain neutral rather than inventing scores', () => {
  const cur = fn('aggregateReportRange')({ sessions: [null], sleepRecords: [{ date: '2026-10-06', durationHr: null }], dayRecords: { '2026-10-06': { aiScore: '', systemScore: 'bad' } } }, { start: '2026-10-06', end: '2026-10-06' });
  assert.equal(cur.avgFocus, null); assert.equal(cur.avgSleep, null);
  assert.equal(cur.avgAI, null); assert.equal(cur.avgSystem, null);
  assert.equal(cur.totalMin, 0);
});

test('goal rings use elapsed calendar days and retain unclamped progress', () => {
  const model = fn('createReportModel')(fixture(), { period: 'week', anchor: '2026-10-06', today: '2026-10-06' });
  assert.equal(model.goalDays, 2); assert.equal(model.goals.hours.target, 4);
  assert.equal(model.goals.hours.percent, 37.5); assert.equal(model.goals.tasks.percent, 50);
  assert.equal(model.deltas.hours.percent, 200);
  const future = fn('createReportModel')(fixture(), { period: 'week', anchor: '2026-10-19', today: '2026-10-06' });
  assert.equal(future.goalDays, 0); assert.equal(future.goals.hours.percent, null);
  const zero = fn('createReportModel')({ goals: { dailyHours: 0 } }, { period: 'day', anchor: '2026-10-06', today: '2026-10-06' });
  assert.equal(zero.goals.hours.percent, null);
});

test('deltas avoid division by zero and distinguish a new baseline', () => {
  const delta = fn('getReportDelta');
  assert.equal(delta(0, 0).percent, null); assert.equal(delta(2, 0).kind, 'new');
  assert.equal(delta(0, 2).percent, -100); assert.equal(delta(3, 2).percent, 50);
});

test('blank ranges never invoke the legacy scoring baseline; over-goal progress is not lost', () => {
  let calls = 0;
  const empty = fn('createReportModel')({}, { period: 'day', anchor: '2026-10-06', today: '2026-10-06', score: () => { calls++; return 15; } });
  assert.equal(calls, 0); assert.equal(empty.cur.avgSystem, null); assert.equal(empty.cur.avgAI, null);
  const state = fixture(); state.goals.dailyHours = 0.1;
  const over = fn('createReportModel')(state, { period: 'day', anchor: '2026-10-06', today: '2026-10-06' });
  assert.equal(over.goals.hours.percent, 500);
});

test('hidden report refresh reads replacement state; legacy template shape and unavailable hooks stay truthful', { timeout: 60000 }, async () => {
  fn('initializeReportExperience'); const b = await startChrome();
  try {
    await b.run(`document.body.innerHTML='<select id="report-period"><option value="day">日</option></select><input id="report-anchor" value="2026-10-06"><div id="report-render-area" hidden></div>';`);
    await b.run(`(async()=>{window.state=${JSON.stringify(fixture())};window.scoreCalls=0;const m=await import(URL.createObjectURL(new Blob([${JSON.stringify(buildSync({entryPoints:[moduleFilePath(new URL('../modules/report-experience.mjs',import.meta.url))],bundle:true,write:false,format:'esm'}).outputFiles[0].text)}],{type:'text/javascript'})));window.r=m.initializeReportExperience({getState:()=>state,today:()=> '2026-10-06',score:()=>{scoreCalls++;return 15},buildPrompt:(period,range,cur,prv)=>{window.promptShape={period,start:range.start,days:cur.days.size,hours:cur.totalHours.toFixed(1),focus:cur.avgFocus.toFixed(1),sleep:cur.avgSleep.toFixed(1),subjects:Object.keys(cur.subjectMap),tasks:cur.tasksDone.length,previous:prv.totalHours.toFixed(1)};return '我的复盘模板'}});r.render();})()`);
    assert.ok(await b.run('r.getText().includes("有进步")'));
    await b.run('state={...state,dayRecords:{"2026-10-06":{aiScore:23,aiScoreNote:"刚刚更新的批注"}}};r.render();document.getElementById("report-render-area").hidden=false');
    assert.ok(await b.run('document.getElementById("report-export-area").textContent.includes("刚刚更新的批注")'));
    assert.equal(await b.run('r.getText().includes("有进步")'), false);
    await b.run('state={};scoreCalls=0;r.render();r.openAI()');
    assert.equal(await b.run('scoreCalls'), 0);
    assert.equal(await b.run('document.querySelectorAll("[data-report-ai-tab=annotate]:disabled,[data-report-ai-tab=reference]:disabled").length'), 2);
    assert.deepEqual(await b.run('promptShape'), { period: 'day', start: '2026-10-06', days: 0, hours: '0.0', focus: '0.0', sleep: '0.0', subjects: [], tasks: 0, previous: '0.0' });
    assert.ok(await b.run('document.querySelector("#report-ai-prompt").value.startsWith("我的复盘模板")'));
    assert.ok(await b.run('document.querySelector("#report-ai-prompt").value.includes("系统均分 —")'));
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('real DOM renders current data safely, preserves export root and scopes styles', { timeout: 60000 }, async () => {
  fn('initializeReportExperience');
  const b = await startChrome();
  try {
    await b.run(`document.head.innerHTML='<meta name="viewport" content="width=device-width, initial-scale=1">';document.body.innerHTML='<button id="launch">AI</button><select id="report-period"><option value="week">周</option><option value="day">日</option></select><input id="report-anchor" type="date" value="2026-10-06"><div id="report-render-area"></div><button id="outside">外部按钮</button>';`);
    await b.run(`(async()=>{window.fixture=${JSON.stringify(fixture())}; window.toasts=[]; window.api={getState:()=>window.fixture,today:()=> '2026-10-06',commit:()=>{throw Error('report must be read-only')},toast:x=>toasts.push(x),advisor:{isInstalled:async()=>true,annotate:async ref=>{window.scoreRange=ref.range},reference:async ref=>{window.referenced=ref}}}; window.module=await import(URL.createObjectURL(new Blob([${JSON.stringify(buildSync({entryPoints:[moduleFilePath(new URL('../modules/report-experience.mjs',import.meta.url))],bundle:true,write:false,format:'esm'}).outputFiles[0].text)}],{type:'text/javascript'})));window.report=window.module.initializeReportExperience(api);window.report.render();})()`);
    assert.equal(await b.run('document.querySelectorAll("#report-export-area").length'), 1);
    assert.equal(await b.run('document.querySelectorAll("#report-export-area script,#report-export-area img,#report-export-area svg[onload]").length'), 0);
    assert.ok(await b.run('document.querySelector("#report-export-area").textContent.includes("需要休息")'));
    assert.equal(await b.run('document.querySelectorAll("[data-report-trend] circle[data-date]").length'), 2);
    assert.ok(await b.run('report.getText().includes("<svg onload=alert(1)>")'));
    assert.ok(await b.run('report.getText().includes("复习")'));
    await b.run('module.initializeReportExperience(api).render();report.render()');
    assert.equal(await b.run('document.querySelectorAll("#report-experience-style").length'), 1);
    await b.call('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    assert.ok(await b.run('document.documentElement.scrollWidth<=375'));
    await b.click('#launch'); await b.run('report.openAI()');
    assert.equal(await b.run('document.querySelector("#report-ai-dialog").open'), true);
    await b.click('[data-report-ai-tab="copy"]');
    await b.run('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw Error("denied")}}})');
    await b.click('[data-report-ai="copy"]');
    await b.waitFor('document.querySelector("[data-report-ai-status]").textContent.includes("手动")');
    assert.equal(await b.run('toasts.some(x=>x.includes("已复制"))'), false);
    await b.run('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.copied=text}}})');
    await b.click('[data-report-ai="copy"]'); await b.waitFor('!!window.copied');
    assert.ok(await b.run('window.copied.includes("复习")'));
    await b.click('[data-report-ai-tab="annotate"]');
    await b.click('[data-report-ai="annotate"]'); await b.waitFor('window.scoreRange?.start==="2026-10-05"');
    assert.equal(await b.run('document.querySelector("#report-ai-dialog").open'), false);
    await b.run('report.openAI()'); await b.click('[data-report-ai-tab="reference"]'); await b.click('[data-report-ai="reference"]');
    await b.waitFor('!!window.referenced');
    await b.run('window.fixture={};report.render();report.openAI()');
    assert.ok(await b.run('document.querySelector("#report-export-area").textContent.includes("暂无学习记录")'));
    assert.equal(await b.run('document.querySelectorAll("[data-report-trend] circle[data-date]").length'), 0);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});
