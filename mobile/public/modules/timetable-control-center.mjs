const SURFACES = new Set([null, 'create', 'import', 'timeline', 'settings']);
const SETTINGS_SECTIONS = new Set(['plans', 'cards', 'reminders', 'help', 'share']);

export function createControlCenterState(input = {}) {
  return {
    surface: SURFACES.has(input.surface) ? input.surface : null,
    settingsSection: SETTINGS_SECTIONS.has(input.settingsSection) ? input.settingsSection : 'plans',
  };
}

export function openControlSurface(state, surface) {
  return { ...createControlCenterState(state), surface: SURFACES.has(surface) ? surface : null };
}

export function selectSettingsSection(state, section) {
  return {
    ...createControlCenterState(state),
    surface: 'settings',
    settingsSection: SETTINGS_SECTIONS.has(section) ? section : 'plans',
  };
}