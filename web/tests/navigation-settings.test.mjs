import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSettings,
  getVisibleTabs,
} from '../modules/settings-state.mjs';
import { createPluginRegistry } from '../modules/plugin-registry.mjs';

const catalog = [{
  id: 'knowledge-base',
  name: '知识库',
  version: '1.0.0',
  entry: 'knowledge-base.html',
  capabilities: ['cards', 'materials'],
}];

test('normalizeSettings defaults to timetable and the compact baseline tabs', () => {
  const settings = normalizeSettings();

  assert.equal(settings.defaultPage, 'learning-clock');
  assert.deepEqual(settings.visibleTabs, ['timetable', 'learning-clock', 'report', 'settings']);
  assert.deepEqual(getVisibleTabs(settings), settings.visibleTabs);
});

test('normalizeSettings hides optional modules until explicitly enabled and visible', () => {
  const settings = normalizeSettings({
    defaultPage: 'tree',
    enabledModules: ['events', 'tree'],
    visibleTabs: ['learning-clock', 'report', 'settings', 'tree'],
    tabOrder: ['tree', 'learning-clock', 'report', 'settings'],
  });

  assert.equal(settings.defaultPage, 'tree');
  assert.ok(settings.enabledModules.includes('tree'));
  assert.deepEqual(getVisibleTabs(settings), ['tree', 'learning-clock', 'report', 'settings', 'timetable']);
});

test('knowledge-base remains not-installed and hidden in default settings', () => {
  const settings = normalizeSettings();

  assert.equal(settings.plugins['knowledge-base'].status, 'not-installed');
  assert.equal(settings.plugins['knowledge-base'].visible, false);
  assert.equal(getVisibleTabs(settings).includes('knowledge-base'), false);
});

test('plugin registry requires install before enable or top-level visibility', () => {
  const registry = createPluginRegistry(catalog);

  assert.equal(registry.get('knowledge-base').status, 'not-installed');
  assert.throws(() => registry.enable('knowledge-base'), /安装|install/i);
  assert.throws(() => registry.setVisible('knowledge-base', true), /安装|install/i);

  const installed = registry.install('knowledge-base');
  assert.equal(installed.status, 'installed');
  assert.equal(registry.enable('knowledge-base').enabled, true);
  assert.equal(registry.setVisible('knowledge-base', true).visible, true);
  assert.equal(registry.get('knowledge-base').visible, true);

  const removed = registry.uninstall('knowledge-base');
  assert.equal(removed.status, 'not-installed');
  assert.equal(registry.get('knowledge-base').visible, false);
});
