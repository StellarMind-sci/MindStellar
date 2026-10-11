import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');
const renderStatus = html.match(/function renderStatus\(\) \{([\s\S]*?)\r?\n\}\s*function checkAlert/);

test('renderStatus tolerates optional status nodes missing during initialization', () => {
  assert.ok(renderStatus, 'renderStatus must remain extractable for the status contract');
  const body = renderStatus[1];

  for (const id of ['stat-streak', 'stat-today-time', 'stat-sp', 'stat-date']) {
    assert.doesNotMatch(body, new RegExp("document\\.getElementById\\('" + id + "'\\)\\.textContent"));
    assert.match(body, new RegExp("const (\\w+) = document\\.getElementById\\('" + id + "'\\);\\s*if \\(\\1\\) \\1\\.textContent"));
  }
});