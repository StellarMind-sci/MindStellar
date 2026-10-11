# Timetable Inline Control Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the standalone timetable-management page with icon-first controls on the timetable and allow the selected timetable to use the system share sheet.

**Architecture:** A pure workspace helper clamps the current week. The timetable module owns a single contextual-surface state instead of a separate management renderer. A small native share service serializes only the selected plan to a cache file, then delegates recipient choice to Capacitor Share; web falls back to Web Share or download.

**Tech Stack:** Browser ES modules, Node test runner, Capacitor Filesystem/Share, Vite, Capacitor Android.

**Spec:** `docs/superpowers/specs/2026-09-14-timetable-inline-control-center-design.md`

## Global Constraints

- Keep the weekly grid primary; do not retain a full-page management route or left management sidebar.
- Preserve the timetable workspace schema and existing import parsers.
- The reminder item is disabled only; it must not store reminder data or request notification permission.
- Share recipient choice belongs to Android/iOS system sharing; do not hard-code QQ or WeChat package IDs.
- Run the hash-checked source sync before the mobile build.

---

### Task 1: Week selector model and shell contract

**Files:**
- Modify: `web/modules/timetable-workspace.mjs`
- Modify: `web/modules/timetable-management-ui.mjs`
- Modify: `web/tests/timetable-workspace.test.mjs`
- Modify: `web/tests/timetable-management-shell.test.mjs`

**Interfaces:**
- Produces: `clampSelectedWeek(value, weekCount): number`.
- Consumes: UI actions `set-week` and `edit-week`.

- [ ] **Step 1: Write the failing model test**

```js
import { clampSelectedWeek } from '../modules/timetable-workspace.mjs';
assert.equal(clampSelectedWeek(-1, 20), 1);
assert.equal(clampSelectedWeek(26, 20), 20);
assert.equal(clampSelectedWeek(6.9, 20), 6);
```

- [ ] **Step 2: Verify RED**

Run: `node --test web/tests/timetable-workspace.test.mjs`

Expected: the import fails because `clampSelectedWeek` is absent.

- [ ] **Step 3: Implement the clamp**

```js
export function clampSelectedWeek(value, weekCount) {
  const maximum = Math.max(1, Math.min(52, Number(weekCount) || 1));
  return Math.max(1, Math.min(maximum, Math.trunc(Number(value) || 1)));
}
```

- [ ] **Step 4: Add and verify the failing shell contract**

```js
assert.match(ui, /data-v2-week-progress/);
assert.match(ui, /data-v2-action="edit-week"/);
assert.doesNotMatch(ui, /timetable-v2-management-nav/);
```

Run: `node --test web/tests/timetable-management-shell.test.mjs`

Expected: RED before the legacy layout is removed, GREEN after the range and number entry route through the clamp.

### Task 1b: Test the control-center state machine as behavior

**Files:**
- Create: `web/modules/timetable-control-center.mjs`
- Create: `web/tests/timetable-control-center.test.mjs`
- Modify: `web/modules/timetable-management-ui.mjs`

**Interfaces:**
- Produces: `createControlCenterState(input)`, `openControlSurface(state, surface)`, and `selectSettingsSection(state, section)`.
- Surface values: `null`, `create`, `import`, `timeline`, `settings`.
- Settings values: `plans`, `cards`, `reminders`, `help`, `share`.

- [ ] **Step 1: Write the failing state-transition test**

```js
const initial = createControlCenterState({ week: 3, weekCount: 8 });
const settings = openControlSurface(initial, 'settings');
const timeline = openControlSurface(settings, 'timeline');
assert.equal(settings.surface, 'settings');
assert.equal(timeline.surface, 'timeline');
assert.equal(timeline.settingsSection, 'plans');
assert.equal(selectSettingsSection(settings, 'share').settingsSection, 'share');
```

The production change this catches is allowing multiple incompatible overlays to stay open or accepting an invalid section.

- [ ] **Step 2: Verify RED**

Run: `node --test web/tests/timetable-control-center.test.mjs`

Expected: RED because the state module is absent.

- [ ] **Step 3: Implement the smallest pure state module**

```js
const surfaces = new Set([null, 'create', 'import', 'timeline', 'settings']);
const sections = new Set(['plans', 'cards', 'reminders', 'help', 'share']);
export function createControlCenterState(input = {}) { return { surface: surfaces.has(input.surface) ? input.surface : null, settingsSection: sections.has(input.settingsSection) ? input.settingsSection : 'plans' }; }
export function openControlSurface(state, surface) { return { ...createControlCenterState(state), surface: surfaces.has(surface) ? surface : null }; }
export function selectSettingsSection(state, section) { return { ...createControlCenterState(state), surface: 'settings', settingsSection: sections.has(section) ? section : 'plans' }; }
```

- [ ] **Step 4: Verify GREEN and consume the module from the UI**

Run: `node --test web/tests/timetable-control-center.test.mjs web/tests/timetable-workspace.test.mjs`

Expected: PASS. Replace mutable independent UI flags with the module state before Task 2 markup work.
### Task 2: Integrate all timetable controls into contextual surfaces

**Files:**
- Modify: `web/modules/timetable-management-ui.mjs`
- Modify: `web/tests/timetable-management-shell.test.mjs`

**Interfaces:**
- Consumes: `clampSelectedWeek`, existing plan/card/timeline renderers, and the existing timetable importer.
- Produces: planner surfaces `create`, `import`, `timeline`, and `settings`; nested settings sections `plans`, `cards`, `reminders`, `help`, and `share`.

- [ ] **Step 1: Write failing shell checks for every requested entry**

```js
for (const action of ['open-create-menu', 'open-import-menu', 'open-timeline', 'open-timetable-settings']) {
  assert.match(ui, new RegExp('data-v2-action="' + action + '"'));
}
for (const section of ['plans', 'cards', 'reminders', 'help', 'share']) {
  assert.match(ui, new RegExp("id:'" + section + "'"));
}
assert.match(ui, /暂未开放/);
```

- [ ] **Step 2: Verify RED**

Run: `node --test web/tests/timetable-management-shell.test.mjs`

Expected: RED while only legacy `open-management` and the four-section sidebar exist.

- [ ] **Step 3: Implement one exclusive surface state**

```js
let surface = null;
let settingsSection = 'plans';
function openSurface(next) { surface = next; editingCard = null; }
```

Render the three upper-right buttons: create menu (`新建时间卡`, `新建计划表`), import source menu delegating to existing import actions, and settings sheet. Render the timeline editor from the time-column corner. Re-host existing plan and card renderers inside settings. Add disabled reminder, static help, and a share entry. Remove the standalone management renderer and its sidebar after every former section has a contextual entry.

- [ ] **Step 4: Verify focused GREEN**

Run: `node --test web/tests/timetable-workspace.test.mjs web/tests/timetable-management-shell.test.mjs`

Expected: PASS with no legacy navigation contract left.

### Task 3: Share the selected timetable through the native system chooser

**Files:**
- Create: `mobile/src/timetable-share-service.mjs`
- Create: `mobile/tests/timetable-share-service.test.mjs`
- Modify: `mobile/src/native-bridge.mjs`
- Modify: `web/modules/timetable-management-ui.mjs`

**Interfaces:**
- Produces: `createTimetableShareService({ filesystem, share, directoryCache, encodingUtf8 }).sharePlan(plan)`.
- Produces: `shareTimetablePlan(plan)` in the native bridge.
- Consumes: the normalized selected plan.

- [ ] **Step 1: Write the failing native-share test**

```js
const result = await service.sharePlan({ id: 'plan-a', name: '秋季课表', cards: [] });
assert.equal(result.path, 'timetables/秋季课表.json');
assert.ok(events.includes('write:timetables/秋季课表.json'));
assert.ok(events.includes('share:file://timetables/秋季课表.json'));
```

- [ ] **Step 2: Verify RED**

Run: `node --test mobile/tests/timetable-share-service.test.mjs`

Expected: RED because the timetable share service is absent.

- [ ] **Step 3: Implement native share and web fallback**

```js
const path = `timetables/${safeName(plan.name)}.json`;
const result = await filesystem.writeFile({ path, directory: directoryCache, data: JSON.stringify(plan, null, 2), encoding: encodingUtf8, recursive: true });
await share.share({ title: '分享时间表', text: plan.name, url: result.uri, dialogTitle: '分享时间表' });
```

Expose the service through `native-bridge.mjs`. In the web module, prefer `window.MindStellarNativeBridge?.shareTimetablePlan(plan)`, then a `navigator.share` file payload, then the existing JSON download implementation. Sanitize filenames but do not mutate plan data.

- [ ] **Step 4: Verify GREEN**

Run: `npm test`

Working directory: `mobile`

Expected: all mobile tests, including the new share-service test, pass.

### Task 4: Full regression, source synchronization, and visual acceptance

**Files:**
- Modify: generated mobile copies only through `mobile/scripts/sync-web-source.ps1`
- Test: `web/tests/*.test.mjs`
- Test: `mobile/tests/*.test.mjs`

**Interfaces:**
- Consumes: final web source and source SHA-256.
- Produces: mobile and Android assets that contain the updated timetable module and UI.

- [ ] **Step 1: Run all web regressions**

Run: `node --test web/tests/*.test.mjs`

Expected: zero failures.

- [ ] **Step 2: Hash-sync the source**

```powershell
$hash = (Get-FileHash -LiteralPath 'web\知星MindStellar-v1.0.html' -Algorithm SHA256).Hash
& 'mobile\scripts\sync-web-source.ps1' -ExpectedSourceHash $hash
```

Expected: `SYNC_OK`.

- [ ] **Step 3: Build and sync Capacitor assets**

Run: `npm run cap:sync`

Working directory: `mobile`

Expected: Vite build and Android asset copy succeed.

- [ ] **Step 4: Verify the user path visually**

Open the timetable. Confirm create has exactly two actions, import exposes supported sources, the time-corner opens the timeline panel, settings contains all five entries, reminder is disabled, share opens the system chooser on Android or downloads on desktop, and slider/number week selection produce the same bounded week.