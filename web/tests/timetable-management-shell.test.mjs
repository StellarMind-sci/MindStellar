import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');
const ui = await readFile(new URL('../modules/timetable-management-ui.mjs', import.meta.url), 'utf8');
const presentation = await readFile(new URL('../modules/timetable-presentation.mjs', import.meta.url), 'utf8');
import { cardEditor } from '../modules/timetable-editor-views.mjs';
import { createPlan } from '../modules/timetable-workspace.mjs';
const timetablePage = html.match(/<main class="page active" id="page-timetable">([\s\S]*?)<\/main>/)?.[1] || '';

test('loads the inline timetable control center without a standalone management route', () => {
  assert.match(ui, /clampSelectedWeek,/);
  assert.match(html, /timetable-management-runtime\.js/);
  assert.match(ui, /node\.showModal\(\)/);
  assert.match(ui, /surface=null;menu=null;resetDrafts\(\)/);
  assert.doesNotMatch(timetablePage, /openTimetableImportModal/);
  for (const action of ['open-create-menu', 'open-import-menu', 'open-timeline', 'open-timetable-settings']) {
    assert.match(ui, new RegExp("'" + action + "'"));
  }
  assert.match(ui, /data-v2-week-progress/);
  assert.match(presentation, /data-v2-action="edit-week"/);
  assert.doesNotMatch(ui, /timetable-v2-management-nav/);
  assert.doesNotMatch(ui, /managementOpen/);
});

test('exposes the approved settings surfaces and card-type editor hooks', () => {
  for (const section of ['plans', 'cards', 'reminders', 'help', 'share']) {
    assert.match(ui, new RegExp("id:'" + section + "'"));
  }
  assert.doesNotMatch(ui, /提醒暂未开放/);
  assert.match(ui, /reminder-center/);
  assert.match(ui, /remind-card/);
  assert.match(ui, /时间表设置/);
  const plan = createPlan({cards:[{id:'sample',type:'course'}]});
  const editor = cardEditor(plan.cards[0],plan);
  assert.match(editor, /data-time-card-type="course"/);
  assert.match(editor, /data-time-card-type="general"/);
  assert.match(editor, /<svg/);
});

test('routes timetable page activation through the inline planner renderer', () => {
  assert.match(html, /renderTimetablePlanner/);
  assert.match(ui, /window\.renderTimetablePlanner\s*=\s*render/);
});

test('initializes the planner even when the document has already loaded', () => {
  assert.match(ui, /document\.readyState\s*===\s*'loading'/);
  assert.match(ui, /else\s*(?:\{\s*)?start\(\);/);
});
