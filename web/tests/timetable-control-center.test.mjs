import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createControlCenterState,
  openControlSurface,
  selectSettingsSection,
} from '../modules/timetable-control-center.mjs';

test('keeps only the newly opened timetable control surface active', () => {
  const initial = createControlCenterState({ week: 3, weekCount: 8 });
  const settings = openControlSurface(initial, 'settings');
  const timeline = openControlSurface(settings, 'timeline');

  assert.equal(settings.surface, 'settings');
  assert.equal(timeline.surface, 'timeline');
  assert.equal(timeline.settingsSection, 'plans');
});

test('routes settings to an approved section and rejects an unknown section', () => {
  const initial = createControlCenterState();
  assert.deepEqual(selectSettingsSection(initial, 'share'), { surface: 'settings', settingsSection: 'share' });
  assert.deepEqual(selectSettingsSection(initial, 'unknown'), { surface: 'settings', settingsSection: 'plans' });
});