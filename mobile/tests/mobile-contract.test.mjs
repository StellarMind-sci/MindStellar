import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexPath = path.join(root, 'src', 'index.html');

test('mobile entry preserves the original UI and adds native bootstrap', () => {
  const html = fs.readFileSync(indexPath, 'utf8');
  assert.match(html, /<title>.*MindStellar/i);
  assert.match(html, /native-bridge|MindStellarNativeModuleReady/);
  assert.match(html, /data-settings-section="data"/);
  assert.match(html, /\.\/scripts\/learning-workspace-runtime\.js/);
  assert.doesNotMatch(html, /<div class="footer-actions"/);
});

test('mobile entry is offline-ready and has touch-safe narrow layout rules', () => {
  const html = fs.readFileSync(indexPath, 'utf8');
  assert.doesNotMatch(html, /fonts\.googleapis\.com|cdnjs\.cloudflare\.com/);
  assert.match(html, /@media\s*\(max-width:\s*600px\)/);
  assert.match(html, /min-height:\s*44px/);
});

test('mobile source ships the classic settings runtime referenced by its synced HTML', () => {
  const entry = fs.readFileSync(indexPath, 'utf8');
  assert.match(entry, /\.\/scripts\/page-settings-runtime\.js/);
  const runtime = fs.readFileSync(path.join(root, 'public', 'scripts', 'page-settings-runtime.js'), 'utf8');
  assert.match(runtime, /MindStellarPageSettings/);
});
