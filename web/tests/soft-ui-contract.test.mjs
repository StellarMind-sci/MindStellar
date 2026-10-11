import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');

test('loads a single soft UI runtime before page content', () => {
  assert.match(html, /<script src="\.\/scripts\/soft-ui-runtime\.js"><\/script>/);
});

test('soft UI runtime covers global shells, key pages, and gentle interaction states', async () => {
  const cssRuntime = await readFile(new URL('../scripts/soft-ui-runtime.js', import.meta.url), 'utf8');
  for (const selector of ['.topbar', '.nav-tab', '.card', '.btn', '.modal', '.pomodoro', '.report-card', '.settings-workspace', '.timetable-v2-management-nav']) {
    assert.match(cssRuntime, new RegExp(selector.replace('.', '\\.')));
  }
  assert.match(cssRuntime, /--soft-radius-panel/);
  assert.match(cssRuntime, /border-radius:\s*var\(--soft-radius/);
  assert.match(cssRuntime, /prefers-reduced-motion/);
  assert.match(cssRuntime, /transform:\s*translateY/);
});
