import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');

test('ships a standalone settings runtime before deferred import runtime', () => {
  assert.match(html, /<script src="\.\/scripts\/page-settings-runtime\.js"><\/script>/);
  assert.ok(html.indexOf('./scripts/page-settings-runtime.js') < html.indexOf('./scripts/timetable-import-runtime.js'));
});

test('uses a brand gear instead of a settings navigation tab', () => {
  assert.match(html, /aria-label="打开设置"/);
  assert.doesNotMatch(html, /<button class="nav-tab"[^>]*data-page="settings"/);
});

test('contains the left settings categories and right content host', () => {
  assert.doesNotMatch(html, /data-settings-section="pages"/);
  assert.match(html, /data-settings-section="data"/);
  assert.match(html, /data-settings-section="functions"/);
  assert.match(html, /data-settings-section="plugins"/);
  assert.match(html, /data-settings-section="other"/);
  assert.match(html, /id="settings-workspace-content"/);
  assert.match(html, /aria-label="返回应用"/);
});
test('implements the approved page, function, plugin, and voice settings controls', () => {
  assert.match(html, /zone\('homepage'/);
  assert.match(html, /zone\('hidden'/);
  assert.match(html, /function moveSettingsPage\(/);
  assert.match(html, /function setSettingsDefaultPage\(/);
  assert.match(html, /function openTemporaryFunction\(/);
  assert.match(html, /function pinFunctionToHomepage\(/);
  assert.match(html, /function setSettingsPluginStatus\(/);
  assert.match(html, /'skill-tree'/);
  assert.match(html, /openVoiceModal\(\)/);
});
test('places the settings control first and uses the new SVG icon system', () => {
  const brand = html.match(/<div class="brand-block">([\s\S]*?)<\/div>/)?.[1] || '';
  assert.ok(brand.indexOf('brand-settings-button') < brand.indexOf('brand-cn'));
  assert.match(html, /function v1UiIcon\(/);
  assert.match(html, /data-ui-icon="settings"/);
});

test('provides inline voice choice and preview instead of a voice-modal entry', () => {
  assert.match(html, /class="settings-inline-voice-select"/);
  assert.match(html, /function renderInlineVoiceOptions\(/);
  assert.match(html, /function testInlineVoice\(/);
  const otherPanel = html.match(/function renderOtherSettingsPanel\(\)[\s\S]*?(?=function renderSettingsWorkspace)/)?.[0] || '';
  assert.doesNotMatch(otherPanel, /openVoiceModal\(/);
});
test('keeps settings concise and exposes function modules from the sidebar', () => {
  assert.doesNotMatch(html, /选择一个功能直接查看/);
  assert.doesNotMatch(html, /点击查看功能页面/);
  assert.match(html, /id="settings-function-subnav"/);
  assert.match(html, /function renderSettingsFunctionSubnav\(/);
  assert.match(html, /function selectSettingsFunction\(/);
});

test('shows only local voices and provides a calendar entry for key dates', () => {
  assert.match(html, /voices\.filter\(voice => voice\.localService\)/);
  assert.match(html, /class="countdown-calendar-button"/);
  assert.match(html, /onclick="openKeyDatesModal\(\)"/);
  assert.doesNotMatch(html, />编辑日期</);
});
test('keeps function previews free of leaked script text and introductory copy', () => {
  assert.doesNotMatch(html, /\$newSettings = @'/);
  const healthPage = html.match(/<main class="page" id="page-health">([\s\S]*?)<\/main>/)?.[1] || '';
  assert.doesNotMatch(healthPage, /class="info-hint"/);
});

test('toggles a function between homepage and hidden states from its sidebar pin', () => {
  assert.match(html, /function toggleSettingsFunctionHomepage\(pageId\)/);
  assert.match(html, /pinned \? 'minus' : 'plus'/);
  assert.match(html, /从首页移出/);
});

test('renders the current date in the clickable key-date calendar control', () => {
  assert.match(html, /class="countdown-current-date"/);
  assert.match(html, /toLocaleDateString\('zh-CN'/);
});