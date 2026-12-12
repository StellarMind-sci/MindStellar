import test from 'node:test';
import assert from 'node:assert/strict';
import runtime from '../scripts/page-settings-runtime.js';

test('migrates legacy tabs into visible and hidden page zones', () => {
  const settings = runtime.normalizeSettings({
    defaultPage: 'report',
    visibleTabs: ['timetable', 'learning-clock', 'report', 'settings'],
    tabOrder: ['report', 'learning-clock', 'timetable', 'settings'],
    enabledModules: ['health', 'events', 'tree'],
  });

  assert.deepEqual(runtime.getHomepageTabs(settings), ['report', 'learning-clock', 'timetable']);
  assert.deepEqual(runtime.getHiddenPageOrder(settings), ['health', 'events', 'reminders']);
  assert.equal(settings.defaultPage, 'report');
  assert.equal(settings.plugins['skill-tree'].status, 'not-installed');
});

test('moves a page across zones and falls back when its default is hidden', () => {
  const before = runtime.normalizeSettings();
  const moved = runtime.movePage(before, 'report', 'hidden', 0);

  assert.deepEqual(runtime.getHomepageTabs(moved), ['learning-clock', 'timetable']);
  assert.deepEqual(runtime.getHiddenPageOrder(moved).slice(0, 1), ['report']);
  assert.equal(runtime.setDefaultPage(moved, 'report').defaultPage, 'learning-clock');
});

test('reorders homepage cards and refuses to remove its final page', () => {
  const one = runtime.normalizeSettings({ homepageTabs: ['timetable'], hiddenPageOrder: ['report'] });
  const protectedState = runtime.movePage(one, 'timetable', 'hidden', 0);
  const reordered = runtime.movePage(runtime.normalizeSettings(), 'report', 'homepage', 0);

  assert.deepEqual(runtime.getHomepageTabs(protectedState), ['timetable']);
  assert.deepEqual(runtime.getHomepageTabs(reordered).slice(0, 1), ['report']);
});

test('installs skill-tree only as plugin metadata without homepage visibility', () => {
  const installed = runtime.setPluginStatus(runtime.normalizeSettings(), 'skill-tree', 'installed');

  assert.equal(installed.plugins['skill-tree'].status, 'installed');
  assert.equal(installed.plugins['skill-tree'].visible, false);
  assert.equal(runtime.getHomepageTabs(installed).includes('skill-tree'), false);
});