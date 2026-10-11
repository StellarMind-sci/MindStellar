# Timetable Inline Control Center Design

## Goal

Replace the standalone timetable-management screen with controls that live on the timetable page, while retaining every existing plan, timeline, and time-card workflow.

## Scope and decisions

- The weekly grid remains the default and primary surface. The old `时间表管理` heading, left management navigation, and full-page inspector are removed.
- The upper-right timetable toolbar contains three icon buttons, in this order: create, import, and timetable settings. Each button has an accessible Chinese label and tooltip.
- Create opens a small anchored menu with exactly `新建时间卡` and `新建计划表`.
- Import opens an anchored menu of the import sources already supported by the application; choosing one delegates to the existing timetable-import flow rather than creating a second importer.
- Timetable settings opens one contextual sheet. It contains `时间表管理`, `时间卡设置`, `提醒`, `帮助`, and `分享`.
  - `时间表管理` contains the existing plan selection, creation, activation, reordering, edit, and export controls.
  - `时间卡设置` contains the existing time-card list and editor.
  - `提醒` is visibly disabled with `暂未开放`; it stores no reminder data and requests no notification permission.
  - `帮助` explains the controls in a static, dismissible panel.
  - `分享` exports the selected plan JSON. In the native shell it invokes the operating-system share sheet, which exposes installed recipients such as QQ or WeChat. On web it uses Web Share when available and otherwise downloads the JSON file.
- The grid's `时间` corner becomes a `时间轴` icon button. It opens the existing timeline editor as a compact contextual panel; it must not navigate away from the timetable.
- The centred week control contains previous/next controls, a progress slider with range `1..selectedPlan.weekCount`, and an inline numeric editor opened by clicking `第 X 周`. Slider and number entry are clamped to the current plan's range and redraw the grid immediately.
- Plan collection, settings, and time-card entry points are not duplicated in the toolbar or a left sidebar. The current plan remains visible as title context only.

## Interaction model

The planner owns a transient `surface` state: `null`, `create`, `import`, `timeline`, or `settings`. The settings sheet owns a nested section: `plans`, `cards`, `reminders`, `help`, or `share`. Opening one surface closes the other; changing the selected plan, week, or edited card preserves the selected plan and returns to the relevant contextual surface after rendering.

`第 X 周` is presentation state, not plan data. The model exposes a single clamp helper so buttons, range input, and numeric input cannot render an invalid week. The selected plan, cards, timeline, and existing serialized workspace schema remain unchanged.

## Cross-platform sharing

A native-only timetable share adapter writes only the selected plan JSON to the cache directory and calls Capacitor Share with that URI. It does not share the full backup and does not promise direct posting to a particular third-party app; the operating system determines which installed recipients (including QQ/WeChat) it offers. The web fallback creates the same JSON payload and uses `navigator.share` only when available; download remains the compatibility fallback.

## Non-goals

- No timetable reminder schema, scheduling engine, notification permission, or alarm delivery.
- No new import parser or new plan/card persistence schema.
- No imitation of the reference application's branding, layouts, or assets.

## Acceptance criteria

1. The page has exactly the three upper-right entry controls and no standalone management page or left management navigation.
2. The plan, card, and timeline workflows remain reachable from their assigned contextual surfaces.
3. Slider, number input, previous, and next controls always keep week selection between `1` and `weekCount`.
4. The settings sheet exposes all five requested entries; reminder is intentionally disabled and share invokes platform sharing or download fallback.
5. Web and mobile tests pass, then the web source is hash-synced, built, and copied into Android assets.