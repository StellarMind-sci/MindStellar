# Navigation, Search and Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement task-by-task. No commits or publication; user authorization overrides skill defaults.

**Goal:** Deliver the approved navigation, cross-workspace search, free/custom-rest timers and device-assisted flow experience in the current HTML application.

**Architecture:** Keep the existing state/transaction and skill-tree record host as the persistence authority. Add focused ES modules bundled by the existing runtime; expose narrow host navigation/timer bridges instead of rewriting the large HTML. Isolate pure flow accounting from device observation and UI; extension/native failures never silently earn or deduct SP.

**Tech Stack:** Browser JS/ES modules, existing esbuild bundle and Node test runner, Node local server, Windows C# helper, Chrome/Edge MV3 extension.

**Spec:** `docs/design/2026-11-08-navigation-search-flow-approved.md`

**2026-11-09 execution status:** Tasks1–6 integrated; core/compatibility 105/105 and browser 23/23 passing. Independent review fixes completed. Task5 full real-device acceptance remains bounded: native smoke and Edge extension transport passed separately, Chrome extension manual setup and real lock/sleep not verified. Detailed per-requirement results: `docs/qa/2026-11-09-navigation-search-flow-acceptance.md`. Checkboxes below retain original planned steps; they are not a claim that every device acceptance step passed.

## Global Constraints
- Preserve dirty checkout, current user data, theme/SVG/a11y. No mobile sync, old desktop rebuild, git commit, or publication.
- Scope authorized after Q1–Q50. Native/extension support only Windows Chrome/Edge, ordinary HTML remains usable elsewhere.
- Free learning >=900 effective seconds; custom study/rest 1–180; selected flow threshold 30–180; flow stake ratio 5% at30 +1pp each3min cap50%; integer floor rewards.
- All financial-like SP writes use existing draft commit, source ID idempotency, never negative balance. No network model use.

## Review Focus
- User switching pages/refreshing during an active session must not lose elapsed time or duplicate settlement (Tasks2/3).
- Uninstalled/disabled plugin search results/index contents must be purged/revalidated (Task4).
- Malformed imported dates/HTML/identifiers must not inject markup, break rendering, or receive reward (Tasks1/4).
- Local service/extension disconnection, stale tokens, sleep cannot be misreported as active monitoring (Tasks3/5).
- Narrow-screen navigation, large font, hidden result container and unsaved editor must remain usable (Tasks4/6).

### Task1: Pure flow model and SP ledger
Files: create `web/modules/flow-domain.mjs`, `web/tests/flow-domain.test.mjs`.
Interfaces: JSON-serializable createFlow({id,thresholdMinutes,stake,now}), transitionFlow(flow,event), summarizeFlow(flow,now), flowQuote(stake,minutes), settleFlowDraft(draft,flow,{sourceId,baseSP,effectiveSeconds,now}). Events record open/close effective intervals, pause/resume, eligibility/grey/violation, offscreen self-review, faults/end. Store flow summary on session; ledger settlements idempotent.
- [ ] RED tests exact rate boundaries30/32/33/165/180; below900 free gate owned Task2; pause below threshold discards flow only;3rd pause requires confirm; violations/grey/recovery/three self-ratings; duplicate settlement and insufficient balance.
- [ ] Implement validated deterministic transitions/quote/settlement; no timers/global IO.
- [ ] GREEN `node --test web/tests/flow-domain.test.mjs`.

### Task2: Timer and flow UI integration
Files: create `web/modules/study-timer-runtime.mjs`, `web/tests/study-timer.test.mjs`; modify main HTML bridge, learning-experience.mjs, skill-tree-host.mjs, runtime entry.
Interfaces: initializeStudyTimer(api,bridge) returns start/pause/stop/setMode/toggleFlow/refresh/dispose; bridge accesses legacy pomoState but routes effective seconds/flow settlement to record host. Durable active session state owned by main commit, interval clock injectable in tests.
- [ ] RED effective wall-clock pauses/free900 boundary/custom-break/no records; active session recovery; mode cannot change while running; settlement retries.
- [ ] Integrate free mode/custom rest icon buttons and selected-mode settings; remove old flow punishment; expose accessible modal for threshold/stake/quote and lists; Q50 grey icon with feedback.
- [ ] Connect helper/extension status via Task5 adapter; never claim ready without both. Persist only needed events; lock/sleep self-review and failure resolution.
- [ ] GREEN focused tests + real browser timer actions using isolated fixture storage.

### Task3: Flow projections and record settlement
Files: skill-tree-host.mjs (root owner), report-experience.mjs, learning-experience.mjs; add `web/tests/flow-report.test.mjs`.
Interfaces: session.studyIntervals[{start,end}], session.flow{qualified,seconds,intervals,thresholdMinutes,source}; report aggregate daily.flowMinutes and per-day timeline.
- [ ] RED cross-midnight clipping, gaps not painted, invalid/legacy no fabricated flow; proportional20% floor; repeat save no duplicate SP.
- [ ] Implement timeline SVG/legend/pointer tooltip and daily flow series, log icon click/hover; preserve old aggregate ordinary learning semantics.
- [ ] GREEN projection tests + browser desktop/narrow/theme rendering.

### Task4: Global search domain/adapters/UI
Files: create global-search.mjs, global-search-ui.mjs, global-search-adapters.mjs and matching tests; plugin-specific locate adapter additions when needed.
Interfaces: createGlobalSearchIndex({providers}) -> rebuild/query/cancel/dispose; provider list({signal,onProgress}) and locate(result); initializeGlobalSearch(api,{navigate}) -> open/refresh/dispose. API host bridge navigation supplied by root; stable kind/id refs mandatory.
- [ ] RED title/fulltext ordering, incremental indexing, enabled/authorized providers only, 10-query history, hostile content escaped, cancellation/stale query.
- [ ] Implement all provider kinds from real state/IndexedDB; expose exact destination adapters for tasks/logs/cards/reports/conversation message/knowledge document/node. No homepage-only fallback.
- [ ] Implement accessible panel/groups/filter/keyboard/history/back; current destination revalidation/errors; protect editor leave confirmation.
- [ ] GREEN domain tests plus actual target-location browser tests for every kind, plugin removal and narrow layout.

### Task5: Native monitor and independent extension
Files: create web/server/flow-monitor.mjs/.cs, web/flow-extension/*, web/modules/flow-monitor-client.mjs, server integration route; focused tests.
Interfaces: server authenticated POST /api/flow/start, /observe, /rules, /stop and GET /api/flow/status; provide session-scoped token connection with extension content-script handoff; client start/stop/poll/rules. Native samples foreground process + lock/resume events only (no mouse/key/screen). Web host origin protections retained.
- [ ] RED request/auth/session/expiry/rule matching/domain/path precedence/one violation dedupe tests.
- [ ] Implement Windows helper compilation/start cleanup, no automatic global monitoring; demand explicit flow session. Independent MV3 extension blocking rules, active-tab observation, blocked page permits grey categorization.
- [ ] Verify compile, mock lifecycle, browser extension loaded in isolated Chromium and live helper on opt-in test session; distinguish tests from real end-user setup.
- [ ] Document install/uninstall/permission boundary and unverified environments; no modifying user's existing browser profile.

### Task6: Sidebar and goals
Files: create workspace-navigation.mjs/.css module, tests; root-owned HTML/runtime bridge.
Interfaces: initializeWorkspaceNavigation(api,{navigate,openSearch,openStats}) -> refresh/dispose, navigation settings stored under state.settings.workspaceNavigation.
- [ ] RED plugin visibility, persistence/order, real statistics inclusive free mode, no duplicate top stats, responsive accessibility.
- [ ] Implement desktop collapsible/mobile modal drawer, core navigation, expansion/order management, single stat card preserving click actions. Remove settings function-page duplicates only.
- [ ] Goal contextual one-line display with empty/met/unset states; preserve real notifications.
- [ ] GREEN browser desktop/narrow/dark/large-font and state save/reopen evidence.

### Task7: Integration review and acceptance
- [ ] Build `npm run build:workspace --prefix web`; run focused existing timer/learning/report/settings/plugin suites and new suites.
- [ ] Fresh reviewer checks all changed files against spec and data/error/race paths; fix actionable issues with regression tests.
- [ ] Browser real interactions and screenshots for original numbered requirements; SP tests isolated from user's data.
- [ ] Add `docs/qa/2026-11-08-navigation-search-flow.md` with per-number evidence and any unverified items. No completion claim for failed/omitted verification.
