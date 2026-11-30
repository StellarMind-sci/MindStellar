import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startChrome } from './helpers/chrome-browser.mjs';
import * as report from '../modules/report-experience.mjs';

const excludedCredential = crypto.randomUUID();

const source = () => readFileSync(new URL('../modules/report-experience.mjs', import.meta.url), 'utf8');
const globalCSS = () => [...readFileSync(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(match => match[1]).join('\n');
const blocks = ['learning', 'goals', 'subjects', 'scores', 'health', 'tasks', 'logs', 'events'];
const state = () => ({
  goals: { dailyHours: 2, dailyTasks: 1 },
  sessions: [
    { mode: 'focus25', startAt: '2026-10-05T09:00:00', durationSec: 3600, taskId: 't', focus: 4, log: '私人学习日志' },
    { mode: 'custom', startAt: '2026-10-06T09:00:00', durationSec: 1800, taskId: 't', focus: 2 },
    { mode: 'break10', startAt: '2026-10-06T10:00:00', durationSec: 600 },
    { mode: 'focus25', startAt: '2026-10-04T09:00:00', durationSec: 900 }
  ],
  tasks: [{ id: 't', title: '私人的任务标题', subject: '数学', completed: true, completedAt: '2026-10-06T09:30:00', privateField: '不应发出' }],
  sleepRecords: [{ date: '2026-10-06', durationHr: 8 }],
  exerciseRecords: [{ date: '2026-10-06', duration: 20, type: '散步' }],
  events: [{ date: '2026-10-06', title: '私人事务', records: [{ text: '讨论记录' }] }],
  dayRecords: { '2026-10-06': { systemScore: 75, aiScore: 0, aiScoreNote: '旧手动批注' } },
  settings: { apiKey: excludedCredential },
  aiAdvisor: { annotations: [] }
});
function reference(data, options) {
  assert.equal(typeof report.createReportReference, 'function', 'missing immutable report reference projection');
  return report.createReportReference(data, { today: '2026-10-06', ...options });
}
async function harness(data = state(), advisor = '') {
  const b = await startChrome();
  try {
    await b.run(`document.open();document.write('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><select id="report-period"><option value="week">周</option><option value="day">日</option></select><input id="report-anchor" value="2026-10-06"><div id="report-render-area"></div></body></html>');document.close();const globalStyle=document.createElement('style');globalStyle.textContent=${JSON.stringify(globalCSS())};document.head.append(globalStyle);`);
    await b.run(`(async()=>{window.state=${JSON.stringify(data)};window.api={getState:()=>state,today:()=> '2026-10-06',toast:()=>{},${advisor}};window.m=await import(URL.createObjectURL(new Blob([${JSON.stringify(source())}],{type:'text/javascript'})));window.r=m.initializeReportExperience(api);r.render();})()`);
    return b;
  } catch (error) { await b.close(); throw error; }
}

test('selected report blocks project real date aggregates without leaking unselected or private fields', () => {
  const data = state(), before = JSON.stringify(data);
  const ref = reference(data, { start: '2026-10-06', end: '2026-10-06', blocks: ['health', 'learning', 'learning'] });
  assert.equal(ref.kind, 'report');
  assert.deepEqual(ref.range, { start: '2026-10-06', end: '2026-10-06' });
  assert.deepEqual(ref.blocks, ['learning', 'health']);
  assert.deepEqual(Object.keys(ref.data), ['learning', 'health']);
  assert.equal(ref.data.learning.totalMin, 30);
  assert.equal(ref.data.learning.sessionCount, 1);
  assert.equal(ref.data.learning.avgFocus, 2);
  assert.equal(ref.data.health.avgSleep, 8);
  assert.equal(ref.data.health.exerciseMinutes, 20);
  assert.ok(Number.isFinite(Date.parse(ref.createdAt)));
  for (const text of ['私人', excludedCredential, '不应发出', 'aiScoreNote']) assert.equal(JSON.stringify(ref).includes(text), false);
  assert.equal(JSON.stringify(data), before);
});

test('references default to all stable blocks and retain zero scores and elapsed goals', () => {
  const ref = reference(state(), { start: '2026-10-05', end: '2026-10-11' });
  assert.deepEqual(ref.blocks, blocks);
  assert.equal(ref.data.learning.totalMin, 90);
  assert.equal(ref.data.goals.hours.target, 4);
  assert.equal(ref.data.scores.avgAI, 0);
  assert.deepEqual(ref.data.subjects, { 数学: 90 });
  assert.equal(ref.data.tasks.length, 1);
  assert.equal(ref.data.tasks[0].privateField, undefined);
  assert.equal(ref.data.logs[0].log, '私人学习日志');
});

test('reference snapshots are deeply immutable and detached from subsequent source edits', () => {
  const data = state();
  const ref = reference(data, { start: '2026-10-06', end: '2026-10-06', blocks: ['events', 'tasks'] });
  data.events[0].records[0].text = '新记录'; data.tasks[0].title = '新任务';
  assert.equal(ref.data.events[0].records[0].text, '讨论记录');
  assert.equal(ref.data.tasks[0].title, '私人的任务标题');
  assert.throws(() => { ref.data.events[0].records[0].text = '改写'; }, TypeError);
  assert.throws(() => ref.blocks.push('logs'), TypeError);
  assert.throws(() => { ref.range.end = '2026-10-07'; }, TypeError);
});

test('invalid dates, reversed ranges and unknown or empty block selections never create a reference', () => {
  for (const options of [
    { start: '2026-02-30', end: '2026-10-06' },
    { start: '2026-10-07', end: '2026-10-06' },
    { start: '2026-10-06', end: '2026-10-06', blocks: [] },
    { start: '2026-10-06', end: '2026-10-06', blocks: ['unknown'] },
    { start: '2026-10-06', end: '2026-10-06', blocks: 'learning' }
  ]) assert.throws(() => reference(state(), options), RangeError);
});

test('uninstalled advisor disables the first two tabs while editable prompt copy stays usable', { timeout: 60000 }, async () => {
  const b = await harness(undefined, 'advisor:{isInstalled:async()=>false,annotate:()=>{throw Error("must not send")},reference:()=>{throw Error("must not send")}}');
  try {
    await b.run('r.openAI()');
    await b.waitFor('document.querySelectorAll("[data-report-ai-tab]:disabled").length===2');
    assert.deepEqual(await b.run('[...document.querySelectorAll("[data-report-ai-tab]")].map(x=>x.textContent)'), ['顾问批注', '引用至顾问', '复制提示词']);
    assert.equal(await b.run('document.querySelector("[data-report-ai-tab=copy]").getAttribute("aria-selected")'), 'true');
    assert.ok(await b.run('document.querySelector("[data-report-ai-install]").textContent.includes("安装")'));
    assert.ok(await b.run('document.querySelector("[data-report-ai-guide]").textContent.includes("报告图片")'));
    assert.equal(await b.run('document.querySelector("textarea").readOnly'), false);
    await b.fill('#report-ai-prompt', '我的编辑后提示词');
    await b.run('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.copied=text}}})');
    await b.click('[data-report-ai=copy]'); await b.waitFor('window.copied==="我的编辑后提示词"');
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('late-bound async advisor receives selected dates and blocks; annotation defaults to the whole report', { timeout: 60000 }, async () => {
  const b = await harness();
  try {
    await b.run('(async()=>{await r.openAI();document.querySelector("#report-ai-dialog").close();api.advisor={isInstalled:async()=>true,reference:async ref=>{window.ref=ref},annotate:async ref=>{window.annotationRef=ref}};await r.openAI()})()');
    await b.click('[data-report-ai-tab=reference]');
    await b.fill('#report-reference-start', '2026-10-06'); await b.fill('#report-reference-end', '2026-10-06');
    await b.run('[...document.querySelectorAll("[data-report-reference-block]")].forEach(x=>{x.checked=x.value==="health"})');
    await b.click('[data-report-ai=reference]'); await b.waitFor('!!window.ref');
    assert.deepEqual(await b.run('ref.blocks'), ['health']);
    assert.deepEqual(await b.run('ref.range'), { start: '2026-10-06', end: '2026-10-06' });
    assert.equal(await b.run('ref.data.health.avgSleep'), 8);
    assert.equal(await b.run('JSON.stringify(ref).includes("私人")'), false);
    await b.run('r.openAI()'); await b.click('[data-report-ai-tab=annotate]');
    await b.click('[data-report-ai=annotate]'); await b.waitFor('!!window.annotationRef');
    assert.deepEqual(await b.run('annotationRef.blocks'), blocks);
    assert.deepEqual(await b.run('annotationRef.range'), { start: '2026-10-05', end: '2026-10-11' });
    assert.equal(await b.run('state.aiAdvisor.annotations.length'), 0, 'report must not approve or persist annotations');
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('plugin removal while dialog is open prevents advisor sends and leaves copy available', { timeout: 60000 }, async () => {
  const b = await harness(undefined, 'advisor:{isInstalled:async()=>window.installed,annotate:async()=>{window.sent=true},reference:async()=>{window.sent=true}}');
  try {
    await b.run('(async()=>{window.installed=true;await r.openAI()})()');
    await b.click('[data-report-ai-tab=annotate]');
    await b.run('window.installed=false'); await b.click('[data-report-ai=annotate]');
    await b.waitFor('document.querySelector("[data-report-ai-tab=annotate]").disabled');
    assert.equal(await b.run('!!window.sent'), false);
    assert.equal(await b.run('document.querySelector("[data-report-ai-tab=copy]").disabled'), false);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('each report block shows only latest approved red ink for that range; summary preserves complete immutable history', { timeout: 60000 }, async () => {
  const data = state();
  const entry = (id, blockId, comment, createdAt, status = 'approved', range = { start: '2026-10-05', end: '2026-10-11' }) => ({ id, blockId, comment, score: 80, createdAt, advisorName: '知星顾问', status, range });
  data.aiAdvisor.annotations = [
    entry('new', 'learning', '<img src=x onerror=alert(1)>最新建议', '2026-10-07T11:00:00Z'),
    entry('old', 'learning', '第一次批注', '2026-10-07T10:00:00Z'),
    entry('pending', 'learning', '未经批准不能叠加', '2026-10-07T12:00:00Z', 'pending'),
    entry('health', 'health', '规律作息', '2026-10-07T09:00:00Z'),
    entry('other', 'learning', '上个月批注', '2026-09-07T09:00:00Z', 'approved', { start: '2026-09-01', end: '2026-09-30' })
  ];
  const b = await harness(data);
  try {
    assert.deepEqual(await b.run('[...document.querySelectorAll("[data-report-block]")].map(x=>x.dataset.reportBlock).sort()'), [...blocks].sort());
    assert.deepEqual(await b.run('[...document.querySelectorAll("[data-report-annotation]")].map(x=>x.dataset.reportAnnotation).sort()'), ['health', 'new']);
    assert.equal(await b.run('document.querySelectorAll("[data-report-annotation] img").length'), 0);
    assert.ok(await b.run('document.querySelector("[data-report-block=learning] [data-report-annotation]").textContent.includes("80")'));
    assert.equal(await b.run('getComputedStyle(document.querySelector("[data-report-annotation]")).color'), 'rgb(166, 45, 53)');
    for (const text of ['第一次批注', '最新建议', '未经批准不能叠加', '上个月批注', '旧手动批注']) assert.ok(await b.run(`document.querySelector('[data-report-annotation-history]').textContent.includes(${JSON.stringify(text)})`));
    assert.equal(await b.run('document.querySelector("[data-report-annotation-history]").textContent.includes("顾问批注汇总")'), true);
    assert.equal(await b.run('JSON.stringify(state)'), JSON.stringify(data));
    await b.run('r.render()'); assert.equal(await b.run('JSON.stringify(state)'), JSON.stringify(data));
    assert.ok(await b.run('r.getText().includes("第一次批注")'));
    await b.fill('#report-period', 'day'); await b.run('r.render()');
    assert.equal(await b.run('document.querySelectorAll("[data-report-annotation]").length'), 0, 'weekly annotations must not bleed into daily reports');
    assert.ok(await b.run('document.querySelector("[data-report-annotation-history]").textContent.includes("最新建议")'));
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('keyboard tab navigation stays usable and dialogs fit main global CSS on desktop and mobile', { timeout: 60000 }, async () => {
  const b = await harness(undefined, 'advisor:{isInstalled:async()=>true,annotate:async()=>{},reference:async()=>{}}');
  try {
    await b.run('r.openAI()');
    await b.run('document.querySelector("[data-report-ai-tab=annotate]").focus();document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))');
    assert.equal(await b.run('document.activeElement.dataset.reportAiTab'), 'reference');
    assert.equal(await b.run('document.querySelector("[data-report-ai-panel=reference]").hidden'), false);
    await b.run('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"End",bubbles:true}))');
    assert.equal(await b.run('document.activeElement.dataset.reportAiTab'), 'copy');
    for (const [width, height] of [[1280, 900], [375, 812]]) {
      await b.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
      const box = await b.run('(()=>{const d=document.querySelector("#report-ai-dialog"),r=d.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,vw:document.documentElement.clientWidth,vh:document.documentElement.clientHeight,scroll:d.scrollWidth,client:d.clientWidth}})()');
      assert.ok(Math.abs(box.x + box.w / 2 - box.vw / 2) <= 1, `horizontal centering at ${width}: ${JSON.stringify(box)}`);
      assert.ok(Math.abs(box.y + box.h / 2 - box.vh / 2) <= 1, `vertical centering at ${width}: ${JSON.stringify(box)}`);
      assert.ok(box.x >= 0 && box.y >= 0 && box.w <= box.vw && box.h <= box.vh);
      assert.ok(box.scroll <= box.client, `dialog must not overflow at ${width}`);
      await b.click('[data-report-ai-tab=reference]');
      assert.ok(await b.run('document.querySelector("#report-ai-dialog").scrollWidth<=document.querySelector("#report-ai-dialog").clientWidth'));
    }
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('invalid user reference selections stay local and rejected callbacks allow retry and copy', { timeout: 60000 }, async () => {
  const b = await harness(undefined, 'advisor:{isInstalled:async()=>true,reference:async()=>{window.sent=(window.sent||0)+1;throw Error("advisor unavailable")},annotate:async()=>{}}');
  try {
    await b.run('window.failureToasts=[];api.toast=message=>failureToasts.push(message)');
    await b.run('r.openAI()'); await b.click('[data-report-ai-tab=reference]');
    await b.run('[...document.querySelectorAll("[data-report-reference-block]")].forEach(x=>{x.checked=false})');
    await b.click('[data-report-ai=reference]'); await b.waitFor('document.querySelector("[data-report-ai-status]").textContent.includes("至少一个")');
    assert.equal(await b.run('window.sent||0'), 0);
    assert.equal(await b.run('document.querySelector("#report-ai-dialog").open'), true, 'validation failure must stay local');
    await b.run('document.querySelector("[data-report-reference-block]").checked=true');
    await b.fill('#report-reference-start', '2026-10-12');
    await b.click('[data-report-ai=reference]'); await b.waitFor('!document.querySelector("[data-report-ai=reference]").disabled');
    assert.equal(await b.run('window.sent||0'), 0);
    assert.equal(await b.run('document.querySelector("#report-ai-dialog").open'), true, 'invalid dates must not hand off');
    await b.fill('#report-reference-start', '2026-10-05');
    await b.click('[data-report-ai=reference]'); await b.waitFor('document.querySelector("[data-report-ai-status]").textContent.includes("重试")');
    assert.equal(await b.run('window.sent'), 1);
    assert.equal(await b.run('document.querySelector("#report-ai-dialog").open'), false, 'callback failure must not reopen the report modal');
    assert.ok(await b.run('failureToasts.some(message=>message.includes("重试"))'));
    await b.run('r.openAI()');
    await b.click('[data-report-ai-tab=copy]');
    assert.equal(await b.run('document.querySelector("[data-report-ai=copy]").disabled'), false);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

for (const action of ['annotate', 'reference']) {
  test(`deferred ${action} handoff closes report before invocation and leaves the real advisor resizable and cancellable`, { timeout: 60000 }, async () => {
    const b = await harness();
    try {
      const pickerSource = readFileSync(new URL('../modules/knowledge-picker.mjs', import.meta.url), 'utf8');
      const windowSource = readFileSync(new URL('../modules/ai-advisor-window.mjs', import.meta.url), 'utf8');
      const styleSource = readFileSync(new URL('../modules/ai-advisor-window-styles.mjs', import.meta.url), 'utf8');
      const cardSource=readFileSync(new URL('../modules/ai-advisor-cards.mjs',import.meta.url),'utf8');const attachmentSource=readFileSync(new URL('../modules/ai-advisor-attachments.mjs',import.meta.url),'utf8');
      const uiSource = readFileSync(new URL('../modules/ai-advisor-ui.mjs', import.meta.url), 'utf8');
      const markdownSource = readFileSync(new URL('../modules/ai-advisor-markdown.mjs', import.meta.url), 'utf8');
      const diagnosticsSource = readFileSync(new URL('../modules/ai-provider-diagnostics.mjs', import.meta.url), 'utf8');
      const errorsSource = readFileSync(new URL('../modules/ai-advisor-errors.mjs', import.meta.url), 'utf8');
      await b.run(`(async()=>{
        const pickerURL=URL.createObjectURL(new Blob([${JSON.stringify(pickerSource)}],{type:'text/javascript'}));
        const styleURL=URL.createObjectURL(new Blob([${JSON.stringify(styleSource)}],{type:'text/javascript'}));
        const uiURL=URL.createObjectURL(new Blob([${JSON.stringify(uiSource)}],{type:'text/javascript'}));
        const markdownURL=URL.createObjectURL(new Blob([${JSON.stringify(markdownSource)}],{type:'text/javascript'}));
        const diagnosticsURL=URL.createObjectURL(new Blob([${JSON.stringify(diagnosticsSource)}],{type:'text/javascript'}));
        const errorsURL=URL.createObjectURL(new Blob([${JSON.stringify(errorsSource)}.replace("'./ai-provider-diagnostics.mjs'",JSON.stringify(diagnosticsURL))],{type:'text/javascript'}));
        const cardURL=URL.createObjectURL(new Blob([${JSON.stringify(cardSource)}.replace("'./ai-advisor-markdown.mjs'",JSON.stringify(markdownURL)).replace("'./ai-advisor-ui.mjs'",JSON.stringify(uiURL))],{type:"text/javascript"}));const attachmentURL=URL.createObjectURL(new Blob([${JSON.stringify(attachmentSource)}],{type:"text/javascript"}));
        const windowCode=${JSON.stringify(windowSource)}.replace("'./knowledge-picker.mjs'",JSON.stringify(pickerURL)).replace("'./ai-advisor-markdown.mjs'",JSON.stringify(markdownURL)).replace("'./ai-advisor-window-styles.mjs'",JSON.stringify(styleURL)).replace("'./ai-advisor-ui.mjs'",JSON.stringify(uiURL)).replace("'./ai-advisor-errors.mjs'",JSON.stringify(errorsURL)).replace("'./ai-advisor-cards.mjs'",JSON.stringify(cardURL)).replace("'./ai-advisor-attachments.mjs'",JSON.stringify(attachmentURL));
        const advisorModule=await import(URL.createObjectURL(new Blob([windowCode],{type:'text/javascript'})));
        window.advisorData={config:{voice:{}},messages:[],proposals:[],window:{x:250,y:80,width:480,height:580,dock:'none'}};
        window.modelPending=false;window.handoffPending=false;window.cancelCount=0;
        window.ui=advisorModule.initializeAdvisorWindow({
          getData:()=>advisorData,
          updateData:async mutator=>{advisorData=mutator(advisorData)||advisorData},
          send:async()=>{modelPending=true;try{await new Promise((resolve,reject)=>{window.resolveModel=resolve;window.rejectModel=reject})}finally{modelPending=false}},
          stop:()=>{cancelCount++;window.rejectModel?.(new DOMException('取消','AbortError'))}
        });
        ui.setInstalled(true);
        const handoff=async ref=>{
          window.reportOpenAtInvocation=document.querySelector('#report-ai-dialog').open;
          window.handoffReference=ref;handoffPending=true;
          try{await ui.submit({reference:ref,text:'分析所选报告'})}finally{handoffPending=false}
        };
        api.advisor={isInstalled:async()=>true,annotate:handoff,reference:handoff};
        await r.openAI();
      })()`);
      await b.click(`[data-report-ai-tab=${action}]`);
      await b.click(`[data-report-ai=${action}]`);
      await b.waitFor('window.modelPending&&window.handoffPending');
      assert.equal(await b.run('reportOpenAtInvocation'), false, 'handoff must release the modal top layer before starting the advisor');
      assert.equal(await b.run('document.querySelector("#report-ai-dialog").open'), false, 'unresolved model must not keep the report modal open');
      assert.deepEqual(await b.run('handoffReference.range'), { start: '2026-10-05', end: '2026-10-11' });
      assert.equal(await b.run('document.querySelector("#ai-advisor-window").hidden'), false);
      assert.equal(await b.run('document.querySelector("#ai-advisor-stop").disabled'), false);
      await b.run('Promise.all(document.querySelector("#ai-advisor-window").getAnimations().map(animation=>animation.finished))');
      const before = await b.run('(()=>{const r=document.querySelector("#ai-advisor-window").getBoundingClientRect(),h=document.querySelector("[data-advisor-resize=se]").getBoundingClientRect();return {width:r.width,height:r.height,x:h.x+h.width/2,y:h.y+h.height/2}})()');
      await b.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: before.x, y: before.y, button: 'left', clickCount: 1 });
      await b.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: before.x + 60, y: before.y + 40, button: 'left', buttons: 1 });
      await b.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: before.x + 60, y: before.y + 40, button: 'left', clickCount: 1 });
      const after = await b.run('(()=>{const r=document.querySelector("#ai-advisor-window").getBoundingClientRect();return {width:r.width,height:r.height}})()');
      assert.ok(after.width > before.width && after.height > before.height, 'real pointer resize must work while the report callback remains pending');
      assert.equal(await b.run('modelPending&&handoffPending'), true);
      const cancel = await b.run('(()=>{const r=document.querySelector("#ai-advisor-stop").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
      await b.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...cancel, button: 'left', clickCount: 1 });
      await b.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...cancel, button: 'left', clickCount: 1 });
      await b.waitFor('cancelCount===1&&!modelPending&&!handoffPending');
      assert.ok(await b.run('document.querySelector("#ai-advisor-status").textContent.includes("已取消")'));
      assert.equal(await b.run('document.querySelector("#report-ai-dialog").open'), false);
      assert.equal(await b.run('state.aiAdvisor.annotations.length'), 0);
      assert.deepEqual(b.exceptions, []);
    } finally { await b.close(); }
  });
}

test('late templates cannot replace edited prompts or a newer dialog session', { timeout: 60000 }, async () => {
  const b = await harness();
  try {
    await b.run('api.buildPrompt=()=>new Promise(resolve=>{window.resolvePrompt=resolve});window.opening=r.openAI();void 0');
    await b.waitFor('typeof window.resolvePrompt==="function"');
    await b.fill('#report-ai-prompt', '保留我的编辑');
    await b.run('resolvePrompt("迟到模板");opening');
    assert.equal(await b.run('document.querySelector("#report-ai-prompt").value'), '保留我的编辑');
    await b.run('document.querySelector("#report-ai-dialog").close();window.resolvePrompt=undefined;window.oldOpening=r.openAI();void 0');
    await b.waitFor('typeof window.resolvePrompt==="function"');
    await b.run('window.oldResolve=resolvePrompt;document.querySelector("#report-ai-dialog").close();api.buildPrompt=()=>"最新模板";r.openAI()');
    await b.run('oldResolve("过时模板");oldOpening');
    assert.ok(await b.run('document.querySelector("#report-ai-prompt").value.startsWith("最新模板")'));
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});
