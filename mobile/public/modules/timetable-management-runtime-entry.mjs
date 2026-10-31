import { initializeTimetableManagement } from './timetable-management-ui.mjs';
import { createTimetableImporter } from './timetable-importers.mjs';
import { applyTimetableImport } from './import-policy.mjs';
import { detectTimetableConflicts } from './timetable-codec.mjs';
import { normalizeSettings, getVisibleTabs } from './settings-state.mjs';
import { createPluginRegistry } from './plugin-registry.mjs';
import { editCompletedSession } from './session-policy.mjs';

// Classic bundle keeps the formal page functional when opened directly with file://.
window.MindStellarModules = {...window.MindStellarModules, createTimetableImporter, applyTimetableImport, detectTimetableConflicts, normalizeSettings, getVisibleTabs, createPluginRegistry, editCompletedSession};

initializeTimetableManagement();
