import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');

test('guards unavailable timetable modules before starting an import', () => {
  assert.match(html, /function v1GetTimetableImporter\(\)/);
  assert.match(html, /课表导入组件未加载。请通过本地服务器打开网页端。/);
  assert.match(html, /location\.protocol === 'file:'/);
});

test('routes every import entry through the guarded importer', () => {
  const handlers = [
    'parseTimetableHtmlInput',
    'parseTimetableUrl',
    'parseTimetablePdfInput',
    'parseTimetableAiInput',
  ];
  for (const name of handlers) {
    const body = html.match(new RegExp('(?:async )?function ' + name + '\\(\\) \\{([\\s\\S]*?)\\n\\}'))?.[1] || '';
    assert.match(body, /v1GetTimetableImporter\(\)/, name + ' must use the import guard');
  }
});

test('handles PDF parser errors through the shared import preview', () => {
  const body = html.match(/async function parseTimetablePdfInput\(\) \{([\s\S]*?)\n\}/)?.[1] || '';
  assert.match(body, /try \{/);
  assert.match(body, /catch \(error\)/);
  assert.match(body, /v1ShowImportPreview\(/);
});
test('does not crash startup when the optional status date element is absent', () => {
  const renderStatus = html.match(/function renderStatus\(\) \{([\s\S]*?)\n\}/)?.[1] || '';
  assert.match(renderStatus, /getElementById\('stat-date'\)/);
  assert.match(renderStatus, /if \(.*statDate|if \(statDate/);
});