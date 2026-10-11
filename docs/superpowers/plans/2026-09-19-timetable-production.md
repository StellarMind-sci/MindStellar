# Timetable Production Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Integrate the approved demo into formal HTML with the four final annotations and persistent, compatible data.

**Architecture:** Retain the page bridge and workspace. Pure projection and sharing helpers support the real UI and PNG output. Bundle the existing classic runtime for direct file opening.

**Tech Stack:** Browser JavaScript, existing esbuild, Node tests, isolated Chrome CDP, existing Capacitor bridge.

**Spec:** Approved demo and 2026-09-19 user request, extending `docs/superpowers/specs/2026-09-14-timetable-inline-control-center-design.md`.

## Global Constraints
- Formal web modules/runtime/HTML and related tests only; minimal native image sharing if necessary. Do not modify the demo or unrelated features.
- Preserve plans, legacy semesters/courses, IDs, exceptions, timestamps, unrelated state, existing imports and JSON exports.
- No reminders, notification permission, remote publication, third-party login, automatic sending or Git initialization.
- Retain three top-right controls, symmetric week arrows/label/slider/date, numbered timeline and title management shortcut.
- Cards settings shows all selected-plan cards. Icon-only plus goes at its heading upper right.
- SVG icons for all settings tabs and time/gear title.
- Four explicit sharing targets: QQ好友、QQ空间、微信好友、微信朋友圈. OS selects actual recipient. Provide selected-week PNG, system share when available, manual save and JSON export. Never claim direct sending.
- Require direct file opening, reload persistence and mobile-safe layout.
- No Git repository: use scoped ledger instead of Git task scripts/commits.

## Review Focus
1. Legacy invalid/missing times remain accessible; missing timeline ends are inferred for presentation only.
2. Active overlapping cards remain visible side by side; future ghosts never cover occupied areas.
3. Editor draft survives type/week toggles and validation failure.
4. Share cancellation does not download or claim successful sending.
5. Reload and native state replacement preserve display preferences and edits.

## Task 1: Compatible workspace and projection
**Files:** `web/modules/timetable-workspace.mjs`; new `timetable-layout.mjs`; layout/workspace tests.
**Interfaces:** `normalizeClock(value)`, `clockMinutes(value)`, `parseWeekText(text,max)`, `weekDate(plan,week,weekday,today)`, `currentPlanWeek(plan,today)`, `projectTimetable(plan,week,today)`, `validateTimeline(timeline)`.
- [x] Write RED tests for display round-trip, duration, ghost expiry/skip/collision, active overlap lanes, date calculation and nonmutating legacy end inference.
```js
assert.equal(projectTimetable(plan,2).occurrences.find(x=>x.cardId==='future').nextWeek,3);
assert.equal(normalizeWorkspace(saved).plans[0].cards[0].display.teacher,true);
assert.equal(normalizeClock('830'),'08:30');
```
- [x] Run `node --test web/tests/timetable-layout.test.mjs web/tests/timetable-workspace.test.mjs`; expect missing behavior failures.
- [x] Implement pure projection and backward-compatible display defaults. Use explicit planner notice for invalid legacy cards.
- [x] Re-run focused tests; expect zero failures.

## Task 2: Sharing and image output
**Files:** new `web/modules/timetable-share.mjs`, `timetable-image.mjs`, share tests; minimal native service extension if needed.
**Interfaces:** `buildPlanExport(plan)`, `shareTimetableFile(payload,dependencies)` returning shared/cancelled/unsupported/failed, `renderTimetableImage(plan,week,options)` returning PNG Blob.
- [x] Write RED tests for selected-plan-only payload, safe filenames, unsupported and cancelled sharing.
```js
const r=await shareTimetableFile(payload,{navigator:{share:async()=>{throw Object.assign(new Error(),{name:'AbortError'});},canShare:()=>true}});
assert.equal(r.status,'cancelled');
```
- [x] Implement no automatic download after share cancellation. PNG uses same projection and selected display fields. Native image support uses cache only.
- [x] Run share tests; expect zero failures. No automated actual social-network posting.

## Task 3: Formal UI and persistence
**Files:** `timetable-management-ui.mjs`; new `timetable-presentation.mjs`, `timetable-styles.mjs` as needed; formal HTML, classic runtime, browser integration.
**Interfaces:** existing page bridge, renderTimetablePlanner, importer functions and control-center state.
- [x] Write RED browser tests for heading plus/icons, editor, plan independence, timeline draft insert/delete/save/cancel, display flags, ghosts, four share entries and reload.
```js
await click('[data-v2-action="open-timetable-settings"]');
await click('[data-timetable-settings-section="cards"]');
assert.ok(await visible('[aria-label="添加时间卡"]'));
await reload();
assert.equal(await cardTitle(),'已保存课程');
```
- [x] Implement drawer and anchored menus, plan properties/order/selection, card details/edit/delete, numeric+picker timeline and sticky right-aligned save.
- [x] Keep drafts until valid commit; preserve invalid/legacy data, offer copy legacy semester instead of overwriting it. Reuse importer.
- [x] Bundle using existing esbuild:
```powershell
& mobile/node_modules/.bin/esbuild.cmd web/modules/timetable-management-runtime-entry.mjs --bundle --format=iife --platform=browser --target=es2020 --outfile=web/scripts/timetable-management-runtime.js
```
- [x] Run browser integration with isolated profile and no relaxed file-access flag; expect passing real interactions and reload.

## Task 4: Acceptance
- [x] Run `node --test web/tests/*.test.mjs` and `npm --prefix mobile test`; expect zero failures.
- [x] Inspect desktop/mobile/drawer/editor/PNG screenshots.
- [x] Fresh independent read-only review; important findings get RED/GREEN fixes.
- [x] Deliver formal entry and verification, explicitly distinguish browser/share-adapter validation from actual Android/QQ/WeChat sending.

## Execution record
User explicitly requested autonomous goal setting and formal development after accepting the demo. Carry forward that design; do not reopen settled layout choices.
Baseline: web 67/67 and mobile 23/23. No Git repository. Use installed apply_patch executable when sandbox helper fails.
