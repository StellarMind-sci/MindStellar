# HTML reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A persistent reminder center for time and condition rules linked to learning data.

**Architecture:** Pure occurrence/condition/domain modules feed a browser runtime with injected clock/delivery. UI edits same rule objects through existing state commit; source adapters reuse timetable occurrences. Root integration wires menus/source entrypoints and backup codecs.

**Tech Stack:** Native ES modules, HTML/CSS, Node test runner, esbuild, isolated Chrome.

**Spec:** docs/superpowers/specs/2026-10-14-html-appearance-reminders.md

## Global Constraints
Only HTML web; retain current checkout and all existing work. No commits/push/native changes. User's confirmed Q1–Q25 controls scope; no foreground control, no account sync. Requirements approval already given; proceed with implementation and integration. Use focused RED/GREEN for meaningful behavior; no tests solely for prose/icons. Shared files have explicit ownership.

## Review Focus
- Hostile imported values: reject invalid theme/rule data without losing saved state.
- Storage failures: no false success, no lost learning records.
- Background/reload and multiple tabs: no repeated notification storms.
- 390px width and 30px base: controls remain usable, no inaccessible dialog actions.
- Existing semantic/course colors and native data: preserve their meanings and schemas.

## Task R1: Domain, scheduler, actions and source adapters
Files: new web/modules/reminders-domain.mjs, reminders-schedule.mjs, reminders-sources.mjs, reminders-runtime.mjs and helpers; tests/reminders-*.test.mjs.
Consumes: existing app state through injected getState/commit; timetable occurrence helpers. Produces: initializeReminders(api) per spec; state.reminders schema documented in module; normalized sources with task deadlineTime and event startTime/endTime.
- [ ] Write failing deterministic cases for all five source types, multi-offset/repeats/end rules/month-end/timetable skips, condition edge and budget, snooze collisions, source completion/deletion and reload deduplication.
- [ ] Implement validation and bounded occurrence calculations, history/quiet/missed delivery rules, native browser capability handling and current-browser persistence.
- [ ] Verify denied notification, failed storage, multiple-tab claim, timezone behavior and injectable clock.
## Task R2: Reminder center and editor UI
Files: new reminders-ui.mjs and reminders-styles.mjs; tests/reminders-browser.test.mjs.
Consumes: R1 runtime/domain APIs. Produces: render(host), openEditor(sourceRef), list/history/settings and notification actions.
- [ ] Browser failures prove saved rule edits, multiple triggers/conditions, paused/active filters, history completion/snooze/skip, important-day management and permission fallback.
- [ ] Implement structured accessible forms for approved rule types (no raw JSON editors); theme/font variables, 390px responsive dialogs.
- [ ] Verify clear current-browser closed-page limitation and persistence after reload.
## Task R3: App integration and backup preservation
Files: web/知星MindStellar-v1.0.html non-CSS; learning-workspace-runtime-entry.mjs; timetable-management-ui.mjs and source entrypoint modules; backup/restore codecs and tests as discovered.
Consumes: initializeReminders(api), sourceRef and source time fields. Produces: independent settings menu, source-linked buttons, app lifecycle/event bridge, backup roundtrip.
- [ ] Test formal settings menu, task/event/card entrypoints and backup roundtrip retain new data.
- [ ] Add reminder settings tab/remove placeholder, optional time inputs, runtime install and source navigation/completion hooks; connect timer/task events without patching unrelated behavior.
- [ ] Check existing timetable/data/settings tests plus reminder formal browser acceptance.
## Task R4: Verification and acceptance
- [ ] Build final web bundle, review complete feature with a fresh reviewer.
- [ ] Run appropriate pure and browser regression; only broaden on failures/new changes.
- [ ] Record every approved requirement, actual commands/results and browser limitations in docs/html-appearance-reminders-acceptance-2026-10-14.md.
- [ ] Refresh local service only as needed, verify it serves final bundle; report local uncommitted state accurately.
