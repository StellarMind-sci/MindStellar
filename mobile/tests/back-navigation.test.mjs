import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackHandler } from '../src/back-navigation.mjs';
test('phone back prioritizes keyboard, modal and page history and serializes repeated presses',async()=>{
 const calls=[];let transient=true,modal=true,nested=true;
 const back=createBackHandler({dismissTransient:async()=>{if(transient){transient=false;calls.push('keyboard');return true;}return false;},getOpenModals:()=>modal?['editor']:[],closeModal:async()=>{modal=false;calls.push('modal');},navigateBack:async()=>{if(nested){nested=false;calls.push('page');return true;}return false;},exitApp:async()=>calls.push('exit')});
 assert.deepEqual(await Promise.all([back(),back()]),['dismissed','pending']);
 await back();await back();await back();assert.deepEqual(calls,['keyboard','modal','page','exit']);
});
import { readFile } from 'node:fs/promises';
import { startChrome } from '../../web/tests/helpers/chrome-browser.mjs';

async function nativeBrowser() {
  const native = await readFile(new URL('../src/native-bridge.mjs', import.meta.url), 'utf8');
  const back = await readFile(new URL('../src/back-navigation.mjs', import.meta.url), 'utf8');
  const dialog = await readFile(new URL('../src/dialog-navigation.mjs', import.meta.url), 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  // Execute the actual registration function, without bootstrapping SQLite/Capacitor.
  // Only the native App event boundary is substituted; DOM/dialogs are real Chrome.
  const start = native.indexOf('function registerNativeBackHandler()');
  const end = native.indexOf('async function createDatabaseConnection()', start);
  assert.ok(start >= 0 && end > start, 'native registration must be available for execution');
  const registration = native.slice(start, end);
  const url = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
  const b = await startChrome();
  try {
    await b.run(`(async () => {
      document.body.innerHTML = '<main id="page-settings" class="page active"></main><main id="page-timetable" class="page"></main>';
      window.backActions = []; window.__mindstellarDefaultPage = 'timetable';
      window.switchPage = page => {
        backActions.push(['navigate', page]);
        document.querySelector('.page.active')?.classList.remove('active');
        document.getElementById('page-' + page).classList.add('active');
      };
      window.closeModal = id => { backActions.push(['legacy', id]); document.getElementById(id).classList.remove('open'); };
      window.closeSkillDrawer = () => { backActions.push(['skill']); document.getElementById('skill-drawer').classList.remove('open'); };
      window.closeTimetableSettings = () => { window.timetableDraft = null; backActions.push(['timetable']); document.getElementById('timetable-v2-drawer').close(); };
      const App = { addListener: async (name, callback) => { if(name === 'backButton') window.nativeBack = callback; }, exitApp: () => backActions.push(['exit']) };
      const { createBackHandler } = await import(${JSON.stringify(url(back))});
      const { createDialogNavigation } = await import(${JSON.stringify(url(dialog))});
      new Function('App', 'createBackHandler', 'createDialogNavigation', ${JSON.stringify(registration + ';registerNativeBackHandler();')})(App, createBackHandler, createDialogNavigation);
      window.addTestDialog = (className, id = '') => {
        const element = document.createElement('dialog'); element.className = className; element.id = id;
        element.innerHTML = '<button>继续</button>'; document.body.append(element); element.showModal(); return element;
      };
    })()`);
    return b;
  } catch (error) { await b.close(); throw error; }
}

test('native back detects all dialog classes, stable collision-free IDs and preserves legacy drawer/page order', { timeout: 60000 }, async () => {
  const b = await nativeBrowser();
  try {
    await b.run(`document.body.insertAdjacentHTML('beforeend', '<div id="native-dialog-1"></div><div id="legacy" class="modal-backdrop open"></div><div id="skill-drawer" class="open"></div>');`);
    for (const flavor of ['hx-dialog', 'experience-dialog', 'rx-ai', 'data-dialog']) {
      await b.run(`window.testDialog = addTestDialog(${JSON.stringify(flavor)}); window.cancelCount = 0; testDialog.addEventListener('cancel', event => { window.wasCancelable = event.cancelable; cancelCount++; });`);
      await b.run('nativeBack()');
      assert.equal(await b.run('testDialog.open'), false, flavor + ' must close before legacy modals/navigation');
      assert.equal(await b.run('wasCancelable'), true);
      assert.equal(await b.run('cancelCount'), 1);
      const id = await b.run('testDialog.id');
      assert.ok(id.length > 0);
      assert.equal(await b.run('new Set([...document.querySelectorAll("[id]")].map(el=>el.id)).size === document.querySelectorAll("[id]").length'), true);
      await b.run('testDialog.showModal(); nativeBack()');
      assert.equal(await b.run('testDialog.id'), id);
      assert.deepEqual(await b.run('backActions'), []);
    }
    await b.run('nativeBack()');
    await b.run('nativeBack()');
    await b.run('nativeBack()');
    await b.run('nativeBack()');
    assert.deepEqual(await b.run('backActions'), [['skill'], ['legacy', 'legacy'], ['navigate', 'timetable'], ['exit']]);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('native back closes the focused top-layer dialog even when opened in reverse DOM order', { timeout: 60000 }, async () => {
  const b = await nativeBrowser();
  try {
    await b.run(`window.first = addTestDialog('hx-dialog', 'first'); first.close(); window.second = addTestDialog('experience-dialog', 'second'); first.showModal();`);
    await b.run('nativeBack()');
    assert.equal(await b.run('first.open'), false);
    assert.equal(await b.run('second.open'), true);
    assert.deepEqual(await b.run('backActions'), []);
    await b.run('nativeBack()');
    assert.equal(await b.run('second.open'), false);
    assert.deepEqual(await b.run('backActions'), []);
  } finally { await b.close(); }
});

test('pending dialog cancel.preventDefault consumes repeated back without closing, navigating or exiting', { timeout: 60000 }, async () => {
  const b = await nativeBrowser();
  try {
    await b.run(`window.under = addTestDialog('experience-dialog', 'under'); window.pending = true; window.guarded = addTestDialog('hx-dialog'); guarded.addEventListener('cancel', event => { if(pending) event.preventDefault(); });`);
    await b.run('nativeBack()'); await b.run('nativeBack()');
    assert.equal(await b.run('guarded.open && under.open'), true);
    assert.deepEqual(await b.run('backActions'), []);
    await b.run('pending = false; nativeBack()');
    assert.equal(await b.run('guarded.open'), false);
    assert.equal(await b.run('under.open'), true);
    assert.deepEqual(await b.run('backActions'), []);
  } finally { await b.close(); }
});

test('timetable cleanup runs once through native cancel, with fallback hook and cancellation guard', { timeout: 60000 }, async () => {
  const b = await nativeBrowser();
  try {
    await b.run(`window.timetableDraft = {edited:true}; window.tt = addTestDialog('', 'timetable-v2-drawer'); window.onTimetableCancel = event => { event.preventDefault(); closeTimetableSettings(); }; tt.addEventListener('cancel', onTimetableCancel);`);
    await b.run('nativeBack()');
    assert.equal(await b.run('tt.open'), false);
    assert.equal(await b.run('timetableDraft'), null);
    assert.deepEqual(await b.run('backActions'), [['timetable']]);
    await b.run('tt.removeEventListener("cancel", onTimetableCancel); timetableDraft={edited:true}; tt.showModal(); nativeBack()');
    assert.equal(await b.run('timetableDraft'), null);
    assert.equal(await b.run('tt.open'), false);
    assert.deepEqual(await b.run('backActions'), [['timetable'], ['timetable']]);
    await b.run('tt.showModal(); tt.addEventListener("cancel", event=>event.preventDefault()); nativeBack()');
    assert.equal(await b.run('tt.open'), true);
    assert.deepEqual(await b.run('backActions'), [['timetable'], ['timetable']]);
    assert.deepEqual(b.exceptions, []);
  } finally { await b.close(); }
});

test('back closes the topmost modal before changing page', async () => {
  const actions = [];
  const handler = createBackHandler({
    getOpenModals: () => ['first', 'top'],
    closeModal: id => actions.push(['close', id]),
    getCurrentPage: () => 'report',
    getDefaultPage: () => 'timetable',
    navigate: page => actions.push(['navigate', page]),
    exitApp: () => actions.push(['exit']),
  });

  const result = await handler();

  assert.equal(result, 'closed-modal');
  assert.deepEqual(actions, [['close', 'top']]);
});

test('back returns to the configured default page when away from it', async () => {
  const actions = [];
  const handler = createBackHandler({
    getOpenModals: () => [],
    getCurrentPage: () => 'settings',
    getDefaultPage: () => 'timetable',
    navigate: page => actions.push(['navigate', page]),
    exitApp: () => actions.push(['exit']),
  });

  const result = await handler();

  assert.equal(result, 'to-default');
  assert.deepEqual(actions, [['navigate', 'timetable']]);
});

test('back exits the app on the configured default page', async () => {
  const actions = [];
  const handler = createBackHandler({
    getOpenModals: () => [],
    getCurrentPage: () => 'timetable',
    getDefaultPage: () => 'timetable',
    navigate: page => actions.push(['navigate', page]),
    exitApp: () => actions.push(['exit']),
  });

  const result = await handler();

  assert.equal(result, 'exit');
  assert.deepEqual(actions, [['exit']]);
});
