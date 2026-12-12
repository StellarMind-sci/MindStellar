import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');
test('the initial document contains one sidebar and no retired statistics or timetable loader', () => {
  assert.equal(html.match(/<aside id="workspace-sidebar"/g)?.length, 1);
  assert.doesNotMatch(html, /<header class="topbar"|id="stat-(?:streak|today-time|sp|date)"|正在载入时间表/);
  assert.match(html, /<section id="workspace-startup"[^>]*role="status"/);
});