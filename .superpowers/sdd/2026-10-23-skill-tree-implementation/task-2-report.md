# Task 2 — skill graph, editor and details

Status: implementation complete for independent UI review; host runtime wiring, real focus/log atomicity, Advisor and Knowledge adapters are separate tasks. No commit/push, HTML/runtime/core edit, subagent, or user-data cleanup performed.

## Owned deliverables

- `web/modules/skill-tree-graph.mjs`: DOM node buttons plus SVG relationships; transient pan/zoom/fit, resize recentering, pointer dragging, pointer predecessor connection, Enter/Space selection and arrow-key movement.
- `web/modules/skill-tree-ui.mjs`: exported initializer, service-backed dialogs/detail/settings, lifecycle/repair/learning controls.
- `web/modules/skill-tree-styles.mjs`: current project theme/font/scale variables, responsive detail layer, reduced motion, accessible focus indicators.
- `web/tests/skill-tree-ui-browser.test.mjs`: real isolated Chrome, actual existing HTML shell, real core service, actual host `commit`, real `Page.reload` persistence.
- `web/test-results/skill-tree-*.png`: light/dark/mobile/large font graph/detail; mobile editor; real legacy 92-node overview/detail.

## Acceptance mapping

| Requirement | Implemented and evidence |
| --- | --- |
| A graph/navigation | All active nodes are buttons with state/progress names. Pan, zoom, fit, recent actual-learning location; domain labels, route highlights and searchable native node/route selectors. Browser asserts recent location, real mouse movement and saved coordinates, failed cycle remains absent. Fit uses min/max of all valid node positions plus card extent, not a selected subset. The actual legacy 92-node graph is rendered; its last node is reached through the selector at 390px, opening readable details. |
| A editing | Browsing/editing are separate. Node numeric coordinates and arrows complement dragging. Checkbox predecessor+threshold editing complements connectors. Node title/coordinates survive UI reconstruction; actual host data survives Page.reload. Domain and ordered shared-node route creation are asserted. Tree/domain/node/route update/archive/restore are exposed through management; node archive/restore and tree active-restore conflict are actually tested. No hard-delete operations. |
| B learning | Start calls host directly. Manual study offers equal split and editable minutes with conservation validation; source ID and start timestamp are captured once per dialog and retained through retry. Test exercises 60 minutes then two-node default30/30 changed40/20. Missing callback visibly disables supplementing. Test callback uses real service allocation, while actual log/base-focus-reward atomic commit belongs to Task3. |
| C/D growth | SP dialog shows wallet/rate/remaining capacity, stable operation ID, validated service transaction; browser verifies 2 SP=36 equivalent minutes. Current target edit first computes progress/rewards/access/remaining SP capacity on a copied core aggregate and opens a separate confirmation. Browser asserts no target mutation before confirmation, then +20SP settlement. Completed phase exposes explicit next-phase form; browser asserts phase creation. Prerequisites explain exact pending parents and open their details; waiver and per-parent threshold editable. |
| G templates | Builtin and personal template selection; new-tree versus append labeled distinctly. Personal save supports whole tree or one selected domain. Browser saves personal template, creates builtin tree, and later uses template UI to append. Only core template commands persist static structures. |
| H recovery | Management displays pending repair reason and original relationships, then explicit corrected predecessor form dispatches confirmed node.repair. Separate ordinary restore is necessary. Browser verifies repair clears only one pending row while leaving node archived, then restores explicitly. |
| I rendering | Existing real body/header remain present; only page-tree content is replaced. Genuine prefers-color-scheme dark/light, 390px, 150% scale, reduced-motion media and actual keyboard activation are checked. ResizeObserver recenters the current node after width changes. Native dialog and responsive detail content scroll rather than truncate. SVG icons have button names/title; zoom/fit/connect have dedicated semantic shapes. |
| Save/conflict | Every dialog captures its opening revision. Its DOM lives outside reactive graph rendering. Durable save failure and unrelated-revision conflict keep edited input; browser asserts exact unchanged draft. Service refusal never displays fake success. |
| Safety | Notes/titles/goals escape HTML. External links are accepted and rendered only for http/https. UI never writes the service snapshot. |

## Exact integration contract

```js
initializeSkillTreeUI(api, {
  service,                 // initialized createSkillTreeService instance
  onStartLearning,         // optional (nodeId: string) => void | Promise<void>
  onRecordLearning,        // optional (request below) => Promise<void>
  knowledge, advisor      // optional dynamic adapters below
})
// returns { render(), openNode(nodeId), renderSettings(hostElement), destroy() }
```

`render()` installs inside existing `#page-tree`; host routes legacy tree render/open handlers here. `openNode` selects/details/centers without updating lastLearnedNodeId. `renderSettings(host)` only renders growth settings and optional delegated Advisor permissions; host retains the existing plugin-enable switch and single Functions entry. `destroy()` unsubscribes service/adapters, closes its dialog, disconnects ResizeObserver and removes its UI.

`onRecordLearning({sourceId,totalMinutes,allocations,startNodeId,startAt,log})` resolves only after real host log + base-focus reward + skill allocation persist atomically. `allocations` entries are `{nodeId,phaseId,minutes}`; sourceId is a generated UUID stable through retry; startAt is the dialog's ISO timestamp; log is user-entered text. Empty associations are allowed; nonempty associations conserve total. Host must reject phase/plugin/version changes and retain actual time when reassignment is necessary. UI does not create a separate log store or call learning.allocate while claiming a real saved log. Fixture adapter calls the actual core service solely to test UI allocation behavior.

Both optional adapters support:

```js
isEnabled(): boolean                        // dynamic installed/enabled/permission state
// Optional. If omitted, function availability enables controls for simple adapters.
disabledReason?(): string                    // short Chinese hint
subscribe?(listener: () => void): () => void  // refresh controls on enable/revoke
```

UI checks isEnabled when rendering and again on click; adapters MUST recheck plugin/scope/tool permissions at execution time. Missing/disabled adapter only disables its own controls and shows a short hint.

Knowledge:

```js
selectExisting({nodeId}): Promise<void>
createAndLink({nodeId}): Promise<void>
renderReferences(hostElement,{nodeId}): void
```

These delegate existing chooser/create-location/reference flows to the Task5 adapter; adapter saves through the same service and supplies reference open/invalid/relink/remove actions in renderReferences. Creation-before-link retries must reuse the created document ID and never delete a successful document. UI does not implement external KB storage or choose disk paths. If renderReferences is absent, references remain visible as escaped stable-ID/title records, including invalid status.

Advisor:

```js
assess({nodeId,host}): void | Promise<void>
build({nodeId,treeId}): void | Promise<void>
renderPermissions(hostElement): void | (() => void)
```

`host` is the current detail element, usable for launch context. Adapter should delegate to existing Advisor window and proposal-confirmation surfaces, not replace the detail without managing its own lifecycle. Assessment owns source collection, proposal/permission/version validation and explicit user calibration confirmation through the service. Build delegates structural planning. Both preserve core growth restrictions. Permission rendering must edit the same central permission configuration as Advisor settings.

## Verification chronology and exact limitations

1. RED: `node --test web/tests/skill-tree-ui-browser.test.mjs` failed before implementation because skill-tree-ui.mjs could not be imported.
2. Real browser iterations found edit-mode persistence on reopen, cycle-alert query scope, resize recentering and genuine dark-theme fixture issues. The body-replacing fixture was removed; final fixture keeps the real shell. Keyboard test was strengthened from mere element existence to actual visible detail; it failed, then Enter/Space activation was fixed.
3. Full UI behavior GREEN with actual host commit/reload, 92-node navigation, repair, tree conflict and physical drag: 1 test passed, 0 failed, duration 27102.1396ms. A final rerun after small modal/settings-style/disabled-hint changes is recorded below.
4. `node --test web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs`: 36/36 pass, 0 failure, fresh duration565.0782ms. No core edits.
5. `git diff --check` for owned UI/tests returned no whitespace errors. Shared baseline lifecycle file emits normal Git LF→CRLF warning.
6. Full web/mobile regression is coordinated by root for Task6; this UI test does not claim final runtime registration, full log atomicity, actual remote AI, actual KB filesystem or Android acceptance.

## Isolation and automatic approval review

An initial request to run the actual-host fixture was automatically rejected because replacing SP/skillTree could overwrite user data. Read-only inspection established: startChrome creates a fresh mkdtemp profile and launches only that profile with --user-data-dir; the HTML non-native saveData writes localStorage; test explicitly rejects native/SQLite/nativeStorage; server uses mock auth/provider/vault with filesystem disabled. With this proof the subsequent request was approved. All fixture state belongs to the isolated temporary Chrome profile, never the user's browser/SQLite/files. No rejection was bypassed.

## Existing Windows cleanup instability — experiments restored

Browser cleanup intermittently fails in the existing helper after UI assertions finish: `Isolated Chrome process tree did not exit`. Parent authorized a narrow diagnostic extension and snapshotted the original helper/lifecycle test. Terminate diagnostics observed both ReturnValue0 and ReturnValue2 for captured PID+creation-time identities; code2 was NEVER treated as success. Exact reported PIDs later disappeared in read-only queries. Expanding polling from1s to5s, using targeted identity queries and a30s command deadline did not produce a reliable full lifecycle GREEN. Kernel HasExited checks distinguished some already-exited objects still listed by CIM, but the Node child exit wait and independent CIM-only process assertion still failed in other runs. A final isolated normal-close diagnostic happened to pass1/1; that does not establish a general fix.

All helper/lifecycle experiments were therefore restored EXACTLY from task-2-helper-base as directed. No unproven shared-infrastructure edit remains. Diagnostic full lifecycle run before restore had12 pass,2 failures,1 timeout; previous baseline1s diagnostics had12 pass,3 fail. These are recorded as existing infrastructure instability for Task6, not hidden as UI acceptance.

## Visual inspection

Actual view_image inspection covered light/dark, mobile graph/detail, 150% detail, mobile editor, legacy overview/detail. Dark is visibly distinct; mobile current node is visible; narrow details and dialog fields remain readable. User-defined coordinates may overlap nodes by choice; no automatic global relayout overrides manual placement. Overview scales down all92 nodes; native node selector and1x centering provide readable individual access.

Screenshots (absolute base `E:/Projects/知星MindStellar/web/test-results/`):

- skill-tree-light.png / skill-tree-light-detail.png
- skill-tree-dark.png / skill-tree-dark-detail.png
- skill-tree-mobile.png / skill-tree-mobile-detail.png
- skill-tree-large-font.png / skill-tree-large-font-detail.png
- skill-tree-mobile-editor.png
- skill-tree-legacy-overview.png / skill-tree-legacy-detail.png

Final current-code UI run after modal centering/settings-style/disabled-hint changes and exact helper restoration: `node --test web/tests/skill-tree-ui-browser.test.mjs` → **1 pass,0 fail**, duration **21938.812ms**, exit0. Diagnostic marker confirms all behavior assertions including actual host reload,92-node navigation,repair and lifecycle conflicts completed. This is current Task2 UI evidence; it does not erase the separately reported intermittent baseline lifecycle-suite failures.

## Task2 Fix round 1 — Important review findings 1–3

Status: all three Important findings repaired for limited independent re-review. Scope remains UI/graph/styles/browser test/report only. Core, host and Chrome helper were not modified. No commit or subagent.

### 1. Preserve archived relationships during unrelated edits

Changes: `skill-tree-ui.mjs` nodeOptions/prerequisites/readPrerequisites/editEntity (around lines88–104). Relationship forms now include archived nodes with an explicit archived label; a node's current archived domain remains a selectable, selected option. Route forms include archived members in original order. Saved relation values are read from the captured form fields, independent of the currently visible active-node catalog. Entity updates submit only logical fields actually changed from the form's initial values, retaining concurrent changes to other fields. No prerequisite deletion or eligibility grant is manufactured by editing notes/title.

Real browser tests: archive prerequisite A → edit B notes → save → B still depends on A and remains locked → restore A → B remains locked at0%; rename route containing archived A → exact ordered members remain[A,B]; edit member of archived domain → original domain ID remains. All three passed in the final focused run.

### 2. Explicit conflict recovery, preserving drafts and latest unrelated fields

Changes: `skill-tree-ui.mjs` conflictRecovery/fieldChanged/entityConflictSummary/commandConflictSummary (lines27–72), dialog revision handling (lines74–86), targetDialog and renderSettings (around lines120–135,168–181).

A conflict exposes “读取最新数据”. Reading never writes or replaces the user's form values. It shows the latest current value and user's draft for each user-edited field. The user explicitly confirms those changes, then separately saves. Only that explicit confirmation updates the captured revision. Another write between read and confirmation refuses the confirmation and requires another read. A later write before save is still refused by the service. Unedited fields are omitted from the patch, so an unrelated concurrent title/cap change survives. Settings follow the same workflow and refresh displayed saved values from the successful snapshot.

Target edits cover both stale initial form and stale confirmation steps: current aggregate is reread, latest progress/reward/new eligibility/SP allowance are recalculated, and the new effects are shown before user reconfirmation. The expected revision from the original preview is retained until explicit recovery. No automatic revision bump or silent overwrite is used.

Real browser tests: conflicting note update retains draft, shows current note, refuses a second stale confirmation, rereads and saves draft while preserving latest title; settings rate conflict saves rate22 while preserving concurrent cap25; target form with new10-minute learning regenerates17%→50% preview; target confirmation after concurrent30-minute learning regenerates50%→100%,15SP pending reward and successor qualification, then confirms exactly once. All four passed in the final focused run.

### 3. Keyboard focus survives redraw and detail navigation

Changes: `skill-tree-graph.mjs` render captures/restores focused node/connector using stable IDs (lines11–25). UI render preserves stable graph/detail/toolbar focus across whole-root refresh; detail refresh preserves focused action; openNode moves focus to “返回技能图”; return restores focus to the selected node.

Real browser test: focus A → actual ArrowRight → persisted x10 with focus still A → second actual ArrowRight → persisted x20 with focus still A → Enter opens detail and focuses its return action → actual Tab reaches edit action → return restores node A focus. All steps passed.

### Minor triage

- Reduced-motion coverage was strengthened to computed animationName/transitionDuration/scrollBehavior. It exposed the host's higher-specificity `transition:...!important` rule: the previous local override did not win. The scoped reduced-motion rule now overrides it; computed values are exactly none/0s/auto in the real host. This assertion passed.
- Long preexisting template/style lines remain a P3 maintenance item, as instructed; this round did not reformat the whole module. New conflict/recovery/settings helpers are expanded for review.

### Commands and outcomes

1. RED before production fixes: `node --test --test-name-pattern='review regressions' web/tests/skill-tree-ui-browser.test.mjs`. All6 initial behavior cases failed: missing archived predecessor/member/domain option, no read-latest recovery, settings recovery absent, lost node focus. The initial settings test also contained an unawaited async fixture reset; it was corrected before final validation. Its underlying recovery behavior is now tested through successful completion. Existing baseline Chrome cleanup also failed, separately from behavior.
2. Intermediate actual computed reduced-motion assertion failed with transition durations0.18s, despite the media query being active; selector specificity was fixed.
3. Final focused command, same command above: **all8 behavior subtests passed**. Parent test exited1 solely in the unchanged Chrome helper cleanup hook (PowerShell owned-process query/termination failure), after behavior completed. Parent duration42940.9354ms. This is not claimed as an all-green suite; infrastructure failure remains Task6's registered issue. No helper experiment was retained or bypassed. The helper SHA256 still exactly matches task-2-helper-base:102E5CA438298DADE768917E6E99E55C217CD5001248A274108525D0E202C3F7.
4. `node --check web/modules/skill-tree-ui.mjs` and owned `git diff --check`: pass, no output.
5. Full UI/helper/project suite was not redundantly rerun in this narrow round, following parent scope; earlier acceptance and Task6 regression boundaries remain separate.

`web/test-results/skill-tree-conflict-review.png` was rendered and actually inspected with view_image: preserved draft and concurrent latest title are visible, while comparison/actions remain reachable in the scrollable dialog. Other Task2 screenshots were not needlessly regenerated.

Final self-check update (same Fix round1, current reviewed code): grouped position/prerequisite/route patches now show the COMPLETE latest group and COMPLETE draft group before explicit replacement confirmation; e.g. latest position0,50 versus draft90,0. This avoids hiding an overwritten coordinate or newly added edge while displaying only one changed subfield. The conflict test now asserts that complete comparison. Last focused run after this change again passed **all8 behavior subtests**; parent failed only in the unchanged helper cleanup hook (`Isolated Chrome process tree did not exit`), parent duration22265.9877ms. No code changes followed this run. The previous42940.9354ms result above remains an earlier iteration, not the final run. Syntax/diff checks pass. This remains behavior PASS plus cleanup failure, never an all-green command claim.
Final command summary:9 TAP tests counted (8 nested behavior tests+1 parent),8 pass,1 fail (parent cleanup hook),exit1,total58361.8652ms. Current conflict screenshot was viewed again after the final run.
