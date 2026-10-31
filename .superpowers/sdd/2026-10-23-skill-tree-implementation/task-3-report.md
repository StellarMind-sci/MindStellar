# Task 3 — host learning integration

Status: implementation ready for independent review. Actual host behavior assertions pass on current code; the final command exits1 solely in the unchanged Chrome cleanup hook. Earlier extended host+navigation command passed2/2. This is Task3 evidence, not whole-feature acceptance. No commit, push, branch, cleanup or subagent.

## Owned changes

- `web/modules/skill-tree-host.mjs` (new): read-only catalog, timer source/phase capture, real session recording, manual provenance, correction and base reward bookkeeping.
- `web/modules/skill-tree-runtime.mjs` (new): service migration, local failure boundary, UI installation, plugin checks and late-bound optional adapters.
- `web/modules/skill-tree-service.mjs`: narrowly scoped trusted host `recordLearning` transaction; shared serial queue and durable publish.
- `web/tests/skill-tree-service.test.mjs`: atomic retry/pending, malformed/locked/stale/plugin-race refusal, ordinary learning despite corrupt plugin initialization.
- `web/tests/skill-tree-host-browser.test.mjs` (new): actual HTML/source.commit/UI/state restore/native-memory fixture tests.
- `web/知星MindStellar-v1.0.html`: necessary lexical timer/catalog bridge, await-save/reset ordering, compact allocation correction form, settings, restore/native-attach refresh and durable milestone events. Removed old active graph/drawer bodies and growth writers rather than keeping writable legacy authority.
- `web/modules/learning-workspace-runtime-entry.mjs`: initializes skill runtime after learning and installs it alongside existing runtimes.
- `web/modules/learning-experience.mjs`, `web/modules/report-experience.mjs`: only current capability names, manual/pending association presentation.
- `web/scripts/learning-workspace-runtime.js`: generated with build:workspace, never hand-edited.
- `web/test-results/skill-tree-host-edit-{desktop,mobile}.png`: actual inspected editor screenshots.

Task3-base comparison before the final one-line button alignment adjustment: HTML95 added/490 removed lines; learning presentation1/1; report3/2; runtime-entry3/1; service43/1; service tests32/0. Shared tracked Git diff also contains user-owned pre-task changes, so it is not the ownership baseline. Domain/UI/graph/styles/AI/KB and helper/lifecycle sources were not edited.

## Task brief acceptance mapping

1. Host tests first: RED browser assertion explicitly failed because `MindStellarExperience.skillTree` was absent. Service RED failed `service.recordLearning is not a function`. Existing5 service tests remained green during RED. Tests then cover no-task focus with visible capability label, original task.skillNodes path, paused timer protection, stable first start/source through resume, browser save failure retaining log/time/source, retry, manual40/20, allocation correction, pending archive/phase changes, native failure/conflict, plugin stop/reopen, Page.reload, restore and native attach.
2. Runtime and shared directory: all old SKILL_TREE_DATA.nodes consumers now read `skillCatalog()`. SKILL_TREE_DATA itself remains untouched migration input. Selector domain labels use current domains; selection offers learnable nodes. Task pills/logs/reports use current titles and stable IDs. renderTree/openSkillDrawer and callable old note/SP/unlock/hour-growth handlers redirect to the new UI or tell users to record/correct learning; no remaining HTML writes to skillProgress. Existing AI-domain legacy notes writer remains Task4 responsibility (reported to root); this task did not modify AI sources.
3. Atomic recording: session + exact allocations + base focus reward + milestone claims share one host commit. `saveLog`/`skipLog` await before clearing inputs/reset. Failed saves leave elapsed time, log, source and phase capture intact. Base reward is unchanged `max(1,round(floor(minutes/15)*focus/3))` for eligible automatic focus; test verifies60min focus3 gives4SP. Manual learning creates a real focus-mode log with `manual:true` and contributes duration/reporting, but adds no automatic base reward. Milestone rewards remain separate.
4. Build and regression: build passes; domain/service/navigation settings43/43; actual host+plugin navigation2/2 on the extended run. Latest host assertions including compact editor and no replay after restore pass, followed by registered helper cleanup failure. Final full web/mobile acceptance stays Task6.

## Exact service extension

```js
service.recordLearning(request, syncMutateHost)
// Promise<{snapshot, pending, result?, events?}>
// request: {sourceId,totalMinutes,allocations:[{nodeId,phaseId,minutes}],
//           startNodeId?,manual?,allowPending?,expectedRevision?}
// syncMutateHost(draft,{pending}) executes inside the SAME durable commit.
```

Trusted local host only: AI `dispatch(command,revision,actor)` remains data-only, schema-restricted and cannot provide callbacks. No generic proposal-status transaction was introduced. Task4 may add a separately reviewed minimal command+proposal settlement entry.

Intent is structured-cloned before entering the shared queue. Revision and plugin state guards THROW and are passed to actual source.commit; mutation is synchronous. Conservation/duplicate-node checks occur before host changes. Domain still validates actual learning and closed allocation schema. Locked ordinary learning refuses; it never silently counts. Archived/missing entities, disabled plugin or changed phase can become pending only when the automatic timer explicitly uses allowPending. The host saves real session/base reward plus the exact intended allocation and recovery reason on that session, while skipping invalid skill growth. Manual supplement refuses changed associations. An unchanged/decreased existing historical allocation is allowed to remain on its original phase/archived node, matching core correction semantics. Empty correction removes previous allocation via existing domain revisions. Unassociated ordinary host focus remains available even if skill initialization failed locally; it does not mutate corrupt skill data.

Host callback checks existing source session ID before creating session/base reward. Domain source/node allocation identity and phase histories prevent duplicate growth/reward. Correcting a completed session uses its original ID/duration/start/end/manual provenance and passes current form revision. Failed/revision-conflicted editor retains its open DOM and inputs. Successful correction clears pending intent and refreshes logs/report. The editor keeps selected allocations and offers an add-capability selector; it does not expand92 unused numeric fields.

Service listeners receive isolated snapshots only after successful durable commit. Throwing subscribers cannot fail persisted work. Host source.commit supplies browser rollback, native failure rejection, and native conflict recovery to current state. Browser tests exercise those actual paths with fixtures.

## Runtime, callback and adapter contract

Installed at `window.MindStellarExperience.skillTree`:

```js
{
 service, ready, isReady(), error(), catalog(), capture(timer),
 startLearning(nodeId), recordTimer(log,focus), recordLearning(request),
 editSession(id,patch,allocations,expectedRevision),
 render(), openNode(id), renderSettings(element), refresh(),
 setAdapters({advisor?,knowledge?}), destroy()
}
```

`ready` is the initial migration promise. It resolves after local handling of failure; consumers must check `isReady()` before depending on plugin data. Learning/advisor/health/reminders initialize synchronously regardless of its asynchronous result. Failure shows a short local plugin message, leaves isReady false and does not claim ready UI. The ordinary unassociated host record path remains usable. No basic learning is delegated to AI/KB.

`catalog()` projects current nodes with `name/title`, `hours`, `branch`, `prereqs`, `progress`, `canLearn`, `phaseId` for compatibility; snapshot mutations cannot edit authority. `render()` uses existing #page-tree and respects current installed/enabled plugin state. `renderSettings()` adds only growth/adapters under the existing enable switch and existing Functions navigation.

UI callbacks are exactly Task2's contracts:

- `onStartLearning(nodeId) => host.startLearning(nodeId)`.
- `onRecordLearning({sourceId,totalMinutes,allocations,startNodeId,startAt,log}) => host.recordLearning(request)`, which resolves only after durable real log+allocation settlement. It marks manual provenance and awards no automatic base reward.

`setAdapters({advisor,knowledge})` fills the Task2 documented adapter shapes. The UI receives stable mutable proxies; proxy subscriptions notify details when adapters are attached/replaced or when each real adapter's subscribe fires. Old adapter subscriptions are released on replacement/destroy. isEnabled is dynamically delegated; absent adapters return false. Actual adapters must recheck their own permissions/scope at execution. Task4/5 can await skillTree.ready then use skillTree.service and setAdapters with their implementations. No temporary second adapter store or fake success.

source.replace triggers refresh without calling the durable-new-event notifier. Native attach likewise refreshes the skill service/UI. refresh temporarily clears readiness, releases stale UI, initializes/validates/migrates imported current state, then mounts a fresh UI and updates host consumers. Test verifies new titles from both state replacement and in-memory native attach reach service/catalog/UI.

## Stable timer lifecycle

- First focus start captures UUID sourceId, first startedAt and each selected node's current phase ID once. Task and direct-node starts share capture. Associated starts wait for migration readiness; unassociated basic focus remains available.
- Resume retains first startedAt/sourceId/phases and original wall-clock behavior. Pause/open-unsaved-log/running/elapsed session is protected when another node start is requested: user returns to learning clock and sees a continue/save prompt; no second timer or reset.
- Mode/custom-duration switches reject an unfinished source, including paused/open log. Existing flow-mode confirmation/restrictions and explicit abandon behavior remain.
- Stop/end opens existing log flow. Default multi-node minutes are equal; log numeric fields allow actual per-node changes and service checks exact conservation.
- Only durable save or existing explicit reset/abandon clears captured source/phase state. Mid-focus archive or phase change preserves session+pending intended old phase. Editor can explicitly reallocate to an eligible current node; test proves corrected20min is counted once.

## Durable milestone event for Task4

```js
{type:'skill.milestone',id:claim.id,claimId:claim.id,
 phaseId:claim.phaseId,nodeId:phase.nodeId,threshold:100}
```

`v1NotifyAdvisorWrites(previous,next)` emits this only for newly committed non-migrated100% claims whose IDs were absent before. It is not a render observer. 50% reward does not claim a completed stage. Source recordSession's previous separate session.completed notification was removed; commit emits it once for new session ID. Source.replace/nativeattach do not replay historical completed claims; migration-created claims are explicitly excluded. Test verifies one milestone for a newly completed phase, repeated renders unchanged, then identical count after replacement/native attach. Initial hydration/restore alone cannot manufacture past completion events.

## Commands and honest results

- RED `node --test web/tests/skill-tree-service.test.mjs`:1 new failure /5 existing passes, missing recordLearning.
- RED isolated `node --test web/tests/skill-tree-host-browser.test.mjs`:1 failure, missing installed skillTree runtime.
- First service extension run:6/6 pass.
- First complete host test:1/1 pass,17766.4919ms including cleanup. During an earlier iteration the fixture incorrectly simulated60min using a30min preset; existing wall-clock clamp correctly restored30, test corrected to select focus60. Timing logic was not altered to fit the fixture.
- Extended `node --test web/tests/skill-tree-host-browser.test.mjs web/tests/plugin-function-navigation-browser.test.mjs`:2/2 pass,21808.7569ms; later extended run2/2 pass,17383.831ms.
- Latest `node --test web/tests/skill-tree-service.test.mjs web/tests/skill-tree-domain.test.mjs web/tests/navigation-settings.test.mjs`:43/43 pass,639.3433ms.
- `npm --prefix web run build:workspace`:exit0, generated12.0mb runtime bundle. Equivalent web-cwd command also passed. An initial root-cwd npm invocation failed ENOENT because package.json is under web; corrected cwd/prefix, no source issue.
- Pure report projection selection: `node --test --test-name-pattern='aggregation|calendar|previous month|timestamp|goal rings|deltas|blank ranges|empty and malformed|score callback|sleep series' web/tests/report-experience.test.mjs`:10/10 pass,433.216ms.
- An accidentally broad non-escalated `node --test web/tests/report-experience.test.mjs web/tests/skill-tree-service.test.mjs web/tests/navigation-settings.test.mjs` ran report Chrome tests:20 pass/5 fail,27644.8158ms. Failing names: AI dialog centered; sleep chart real observed dates; KPI icons registry; hidden report refresh; real DOM safe render. Reported errors were helper Get-CimInstance access denied. This is not report-browser acceptance; no unsupported helper fix or repeated unchanged retry was attempted. Full report browser regression belongs Task6.
- After compact editor changes, host command passed1/1,13416.2346ms. Final current-code host command with SVG save/close and explicit restore-event assertion reached **all behavior assertions**, then failed only `hookFailed: Isolated Chrome process tree did not exit` in unchanged windowsTree cleanup. Test body diagnostic is present. TAP0pass/1fail,29673.9988ms,exit1; parent duration18994.3672ms. This final command is not claimed green and was not rerun hoping cleanup would pass.
- Inline JS syntax:8 classic script blocks parse using vm.Script. node --check on host/runtime/service passes. Owned tracked git diff --check passes.

## Isolation and visual review

Every actual-host browser escalation explicitly states: helper-owned mkdtemp Chrome `--user-data-dir`; isolated server with knowledgeFilesystem:false and mocked auth/provider/vault; test rejects real native storage before seeding; session/SP/skill writes confined to the temporary profile's localStorage. Native rejection/conflict/attach tests inject only in-memory objects/arrays and never connect actual SQLite/personal browser/files. No user storage is seeded. Helper source is unchanged: SHA256102E5CA438298DADE768917E6E99E55C217CD5001248A274108525D0E202C3F7, matching Task2 baseline. No browser helper/lifecycle edit or cleanup experiment.

Actual view_image inspection covered current desktop and390px correction editor. Existing allocated/invalid node, numeric minutes, add-node selector, log/task/focus fields and reachable save/cancel/semantic SVG close/save are visible. Mobile width does not overflow. Reduced a preliminary long all-node field list to compact selected rows after actual screenshot review. Full theme/font/Android matrix remains Task6 and existing Task2 evidence.

## Self-review and remaining integration boundaries

Shared source.commit remains sole persistence, throwing guards and synchronous mutation retained. No second writable skillProgress/catalog introduced; legacy migration snapshot constant not rewritten. Service/source IDs, phase-captured pending paths and successful-event notifier reviewed together. No task, learning log, wallet or allocation is cleared before persistence succeeds. Manual supplements do not generate automatic focus-base SP. Historic allocations/rewards remain intact during correction and archive.

Task4 must finish actual Advisor adapter/tool permission/runtime integration and retire AI-domain legacy skillProgress note writes. Task5 must finish actual knowledge adapter. Task6 owns final full web/mobile, backup/state validation acceptance (including new session.skillAllocations/pendingSkillAllocation fields), helper infrastructure issue, and final acceptance document. No claim of those capabilities being complete here. Root supplies independent review; no subagent reviewer was spawned.

Final root visual review agreed compact desktop/mobile layout is readable and390px does not crop. Root noted SVG/text vertical stacking in save buttons; both modified host save buttons now use existing inline-flex/center/gap convention as a minimal style-only correction. No behavior source or bundle changed after the final host command; no redundant browser suite rerun was performed for this alignment. The saved screenshots precede only that alignment adjustment.

## Task3 Fix round1 — three Important independent-review findings

Status: all three findings implemented for limited independent re-review. This section supersedes the initial report's assumptions about metadata edits and old-session associations. No domain change, helper change, broad-suite rerun, subagent or commit. Reviewed baseline is `task-3-review-base`.

### Important1 — disabled plugin allocation removal

`skill-tree-service.mjs` now rejects existing-source/session allocation operations while the plugin is disabled, including empty allocations that previously bypassed the check. No host mutator runs in that refusal, so authoritative allocation minutes, session association fields, pending state, wallet and notifications remain unchanged. A newly finished ordinary timer can still preserve actual time with pending intent when a plugin was disabled during focus; it cannot use that path to change an already persisted source.

The narrowly extended trusted host API is:

```js
service.recordLearning({sourceId,metadataOnly:true,expectedRevision?},syncMutateHost)
```

This is explicitly a **trusted local host** callback path, not an AI command. It requires an existing session; it keeps the same serial queue, throwing revision/plugin-race guards, synchronous mutator, rollback and publish-after-success contract. It never invokes learning.allocate. Its callback in host.editSession updates only explicitly supplied `taskId/log/focus` and `updatedAt`; it does not reconstruct session association/time/provenance fields. Existing exact allocation records, skillNodes, skillAllocations and pendingSkillAllocation remain byte-for-byte unchanged. No generic external/AI mutation callback was introduced.

host.editSession treats omitted allocations or an unchanged normalized allocation set as metadata only. Thus an unrelated log/focus correction succeeds even while disabled, including an unchanged archived/retired/pending association. An actual changed/removed allocation is refused until plugin reenable, and the current editor keeps all unsaved inputs open. Test toggles a checked association off while disabled, verifies refusal with20 authoritative minutes and original session association, then restores the checkbox and saves only text successfully.

### Important2 — old logs with skillNodes but no precise allocation

`skill-tree-host.mjs` distinguishes old sessions with neither pendingSkillAllocation nor skillAllocations from exact modern records. Metadata-only old-session corrections preserve original skillNodes, source ID, actual duration/start/end, existing focus when omitted, provenance and unrelated fields. They do not create skillAllocations, learningSources, minute revisions or additional wallet entries. Explicit nonempty numeric allocations for an old record are refused with an explanation; they cannot re-count migrated growth.

The legacy editor is deliberately limited to task/log/focus metadata: it shows the original stable-ID/title associations, including missing IDs, plus “旧记录未保存分钟分配，保留原关联。” It exposes neither invented numeric inputs nor an add/remove association editor. Saving this mode passes allocations=undefined. Compatibility callers passing empty [] for an old record also preserve its original associations, because [] previously meant the unpopulated form rather than an explicit user removal. Changing legacy capability membership is not offered in this minimal recovery path; adding fabricated past minutes is never a substitute. Users can still record new actual learning separately.

The follow-up partial-patch test found and fixed an additional metadata defect: `{log}` alone previously assigned undefined to focus/taskId. The metadata path now changes only keys actually supplied. Actual allocation corrections also preserve old log/focus/taskId when omitted.

### Important3 — directly resolve pending obsolete phase to the same node

The session form now labels pending obsolete-phase rows “阶段已变化”. If that same node currently permits learning, it offers a semantic SVG “改用当前阶段” button. First activation exposes a separate “确认改用当前阶段” action without changing the captured phase. Second activation rechecks current node/phase and changes only the form's intended phase. Save then uses the original source/time record and existing atomic service transaction to resolve directly into that node's current phase. Another phase change refuses confirmation/save rather than silently moving time.

Already-authoritative historical allocations are labeled “历史阶段” and retain their existing core history; the phase reassignment action is limited to pending intents, so this fix does not claim a domain capability to move already-counted old-phase allocations. No domain edit was needed.

Real browser test starts20min focus on a1min-target node, completes/advances it during focus, saves pending old phase, opens editor, performs both explicit actions, and saves once. It verifies the allocation's same node/new phase, cleared pending, identical session/source/start/duration and unchanged number of base-focus reward entries. It does not require the earlier workaround of saving no association and reopening.

### Exact verification and outcomes

1. New `web/tests/skill-tree-host.test.mjs` RED: `node --test web/tests/skill-tree-host.test.mjs` →0pass/2fail,700.2191ms. Expected failures: missing rejection when disabled removal attempted; legacy skillNodes became[] instead of `[a,unknown-old]`. An initial optional-argument RED also showed existing editSession could not handle omitted allocations; the final reproduction uses the actual old[] path to expose original erasure.
2. Actual isolated-browser RED: `node --test --test-name-pattern='review regressions' web/tests/skill-tree-host-browser.test.mjs` → all3 behavior subtests failed exactly as review described; parent also failed unchanged cleanup.0pass/4fail,22599.4442ms,exit1. Failure1 session association cleared; failure2 legacy IDs erased; failure3 no obsolete-phase label/resolution action.
3. Initial implemented host+service checks:10/10pass,1042.2821ms. After adding direct service regression:11/11pass,1028.2953ms.
4. Same focused browser command after fixes: **3/3 behavior subtests pass**, covering actual saved state, retained draft and one-save same-node phase recovery. Parent fails only `hookFailed: Isolated Chrome process tree did not exit` in unchanged windowsTree. TAP3pass/1fail,20977.7071ms,exit1; parent19988.0426ms. No product assertion failed. No repeated unchanged run hoping for green was performed.
5. Additional partial metadata PATCH RED: host unit command1pass/1fail,537.859ms, expected undefined-focus failure. Conditional field updates repaired it. Final `node --test web/tests/skill-tree-host.test.mjs web/tests/skill-tree-service.test.mjs` → **11/11pass**,699.9475ms,exit0. This last narrow conditional-key change is covered directly by the unit test; the already-passing UI browser path supplies all three metadata keys and was not redundantly rerun.
6. Final `npm --prefix web run build:workspace` →exit0,generated12.0mb bundle,2504ms. `node --check` host/service and owned HTML git diff --check pass. Inline8 classic script blocks parsed before browser run; actual browser loaded the final form successfully.

Browser isolation remains the original helper-owned mkdtemp `--user-data-dir`, mock auth/provider/vault, knowledgeFilesystem:false, explicit no native storage assertion before fixture writes. No personal browser profile, actual SQLite, real user session/SP state or knowledge files touched. Helper SHA256 remains102E5CA438298DADE768917E6E99E55C217CD5001248A274108525D0E202C3F7. Existing initial screenshots remain earlier editor evidence; this fix's new labels/confirmation/legacy mode were exercised in the real DOM by focused browser assertions, without claiming new screenshots or a fresh complete layout matrix.

Owned fix files: host/service modules, main HTML, host-browser/service tests, new host unit test, generated workspace bundle and this report. No edits to domain, shared UI/graph/styles, AI/KB, helper/lifecycle, acceptance document or other user-owned work. Awaiting root's independent limited diff re-review; full regression remains Task6.
