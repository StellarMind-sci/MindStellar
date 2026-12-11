# Task 4 — skill-tree Advisor integration

Status: implementation ready for independent source review. Final mobile source sync/build passed; see final build evidence below. No commit, push, device installation, credential use, cleanup, or subagent. Existing dirty work is preserved against task-4-base/manifest.json.

## Capabilities and authoritative write path

New `web/modules/skill-tree-advisor.mjs` registers 22 tools: `skill_{tree,domain,node,route}_{read,create,update,delete,restore}`, `skill_phase_target`, `skill_calibrate`. Existing `skill_update_note` now produces `node.update` on state.skillTree; it cannot write legacy skillProgress. Read/create/update/archive/restore permissions are separate entries in the existing config.capabilities. `delete` means recoverable archive with original IDs/history intact. Node/domain/tree archive previews and applied records identify affected routes and dependent nodes, explicitly retaining prerequisites.

Schemas are closed recursively. Node creation supports static goal, target minutes, layout and prerequisites; updates cannot write allocations, SP, rewards, active phase, confirmed calibration or arbitrary growth fields. Domain validation remains unchanged. No next-phase activation tool exists. Pure domain mutation is used only on disposable preview copies. All actual skill writes use the single skill service queue.

Minimal new trusted local API in skill-tree-service.mjs:

```js
service.atomicCommand(command, expectedRevision, actor, syncSettleHost, authorizeCurrentState)
// Promise<{snapshot,result?,events?}>
```

The strict command is cloned before queuing. Revision/plugin checks and the trusted authorization callback run before and inside commit and as its durable guard. Skill change and proposal status share one synchronous host transaction; failed persistence publishes nothing. Callbacks are never exposed in a model schema. Task3 recordLearning, metadataOnly and ordinary dispatch remain unchanged.

Advisor settlement regenerates the command from the closed tool/args schema rather than trusting a stored command payload. It rechecks current installation, capabilities, plugin data permission, revision, pending status, autonomy intersection and active job state. Duplicate decisions cannot apply twice. New entity IDs are deterministic when omitted by the model. Background IDs are `background-{resultId}-{callId}`; per-call settlement is durable before result receipt/ack. Repeated delivery recognizes already settled proposals, including a retry after receipt failure.

Foreground ordinary requests retain the existing preview/approve/cancel/edit strategy. An explicit `send(text,references,{autonomous:true,jobId?})` uses currently authorized structural autonomy. Background results apply eligible structures through the same service; calibration and targets with existing allocations/SP/calibration always remain pending confirmation. Explicit jobs remain independent of the global autonomy enabled switch but still need the configured autonomous capability intersection for direct structural application. Cancelled/paused jobs cannot apply.

Calibration commands bind node, phase, revision, target-derived percentage adjustment, reason, source and exact user text/attachment references. Confirmation can establish a locked-node exception without inventing learning time. Editing the proposal retains the original submitted evidence. Later learning/phase/target changes cause a revision conflict; cancelled or revoked proposals cannot apply. Accumulated target edits preview computed progress and wallet consequences and require user confirmation.

## Context, shared settings and existing UI

`readAdvisorContext` and background snapshots project only readable structural collections/current phases and derived progress. They exclude migration snapshots, allocation source histories and past evidence payloads. Each category's read capability controls its collection. Object reads accept an optional ID; unrestricted reads cover the whole tree, including recoverable archived objects. Background results compare the stored revision, then build previews from the current authoritative state; they never install an old skill snapshot.

Runtime-entry sets `api.skillTreeService` and mounts the adapter through `skillTree.setAdapters`. Existing node detail → 顾问 → 提交成果/协助规划 opens the existing Advisor window and attachment composer. The selected node/tree is a compact `skill-tree` reference; internal IDs/phase IDs are not inserted into visible message text. The reference's current permission, object, phase and revision are validated when sent. A stale reference asks the user to select the capability again. No new confirmation surface is introduced. Cards show 顾问建议校准 / 已确认校准, reason/source/percent and actual computed progress/time/wallet. Existing SVG approve/edit/cancel controls remain in use.

Skill settings edit the same `config.permissions.plugins`, `config.capabilities`, `config.autonomy.enabled` and `config.autonomy.capabilities` as Advisor settings. Groups are collapsed by object type. Autonomous controls disable when their corresponding global capability is disabled. Advisor settings include the skill milestone event and no longer claim every authorized structural action always needs another confirmation. Actual browser testing exercises both rendered permission surfaces in both directions.

Stable `skill.milestone` IDs from Task3 are preserved by notifyEvent instead of receiving a new timestamp suffix. The existing event scheduler, jobs, interval/time window/budget configuration and trigger dedup remain the only scheduler. Node/phase/claim metadata is allowlisted in event context.

## Exact adapter / Task5 evidence contract

```js
createSkillTreeAdvisorAdapter({source, advisor, skillTree, resolveEvidence?})
// {isEnabled,disabledReason,subscribe,assess,build,submitEvidence,renderPermissions}
adapter.assess({nodeId,host?})
adapter.build({nodeId?,treeId?})
adapter.submitEvidence({nodeId,text,references:[]}) // delegates advisor.send
resolveEvidence(reference) => Promise<{revision, text, ...sourceMetadata}>
```

`isEnabled` always exists and dynamically reads current Advisor/skill plugin and plugin-data permission. Methods recheck at execution; settlement rechecks again. `renderPermissions(host)` returns its subscription cleanup.

Only explicitly selected `knowledge-document` references invoke resolveEvidence, capturing that document's version at submission. An existing `knowledge-quote.snapshot` is cloned as-is and never resolved to newer text. Resolution must return a truthy revision and string text; additional document ID/name/location metadata is retained. Frozen results are attached as existing text-file references with JSON snapshot text; the eventual calibration stores those exact references. The selected skill reference is appended to the same message. Text and existing attachments work without KB. No whole-library scan occurs for skill-targeted messages.

Task5 can remount the adapter with `skillTree.setAdapters({advisor:createSkillTreeAdvisorAdapter({source,advisor,skillTree,resolveEvidence})})`; this does not replace the knowledge adapter. The full Advisor runtime is available at `MindStellarExperience.advisor`, source at `__mindstellarExperienceApi`, skill runtime at `MindStellarExperience.skillTree`. The initial mount intentionally has no KB resolver. Task5 owns document picker/new-document bridging and resolves explicit whole-document selections. No KB/domain/UI/graph module was modified here.

## Runtime and native status semantics

Browser direct mode depends on its live page; local-web analysis depends on the existing service; desktop close and Android WorkManager keep their existing lifecycle guarantees. No new background service exists. The analysis worker returns tool candidates, never mutates skills. Before a live host consumes them they are analyzed/pending application; no claim of already-updated skills is made. Host proposal status is pending (requires confirmation), applied (authorized structure), approved (confirmed), cancelled, or refusal recorded as failed activity. Receipt activity distinguishes applied/pending/failed/received. Current permission, revision and job cancellation are checked again at application.

Android AdvisorPolicy includes exactly the 22 new skill tools plus the compatibility note tool, with plugin-category/global/autonomous intersection. AdvisorWorker event prompts and AdvisorProtocol final system prompt state that background results await host application and calibration/accumulated target edits need confirmation. Root explicitly authorized the small AdvisorProtocol prompt extension and snapshotted it. Native schema definitions still come from web's validated tool list, with native policy filtering independently enforced.

## Actual changed source files

Compared with task-4-base (which includes previous dirty work), changed existing files:

- web/modules/ai-advisor-background.mjs
- web/modules/ai-advisor-cards.mjs
- web/modules/ai-advisor-domain.mjs
- web/modules/ai-advisor-service.mjs
- web/modules/ai-advisor-settings.mjs
- web/modules/ai-advisor-window.mjs (one compact skill reference preview)
- web/modules/learning-workspace-runtime-entry.mjs
- web/modules/skill-tree-service.mjs (trusted atomicCommand only)
- web/tests/ai-advisor-domain.test.mjs (legacy note/context expectations now target new authority; non-skill preview coverage retained)
- mobile/android/app/src/main/java/com/mindstellar/study/AdvisorPolicy.java
- mobile/android/app/src/main/java/com/mindstellar/study/AdvisorWorker.java
- mobile/android/app/src/main/java/com/mindstellar/study/AdvisorProtocol.java
- mobile/tests/ai-advisor-native.test.mjs
- web/scripts/learning-workspace-runtime.js (generated)

New: web/modules/skill-tree-advisor.mjs; web/tests/skill-tree-advisor.test.mjs; web/tests/skill-tree-advisor-browser.test.mjs. Report/test logs/screenshots are under this task directory and web/test-results. Generated mobile copies are described below. HTML and independent native main/bridge/state-codec modules are untouched by hand.

## Tests and evidence

1. Initial RED: `node --test web/tests/skill-tree-advisor.test.mjs` failed `Unknown tool: skill_node_create`. Initial GREEN 1/1. Expanded focused suite now **12/12**, including all four categories' actual CRUD, independent read denial, recoverable IDs, strict growth injection denial, atomic disk failure, permission change at durable guard, concurrent double approval, cancellation, later learning conflicts, background applied dedup, cancelled jobs, accumulated target pending, locked-node calibration without time fabrication, shared milestone dedup, and frozen selected KB evidence.
2. Covering command: `node --test web/tests/ai-advisor-domain.test.mjs web/tests/ai-advisor-service.test.mjs web/tests/skill-tree-advisor.test.mjs web/tests/skill-tree-service.test.mjs web/tests/ai-advisor-background.test.mjs` — **112/112**, exit0, 3638.7598ms after final source edit. Full output: task-4-tests.txt. Earlier 4 legacy-domain failures were old skillProgress assertions; scenarios were ported to new authority rather than restoring dual writes.
3. Browser: `node --test web/tests/skill-tree-advisor-browser.test.mjs` via isolated temporary Chrome. Latest complete command after applied-calibration evaluation fix: **1/1**, exit0, 14020.2852ms; all actual behavior assertions and cleanup completed. Real host commit, selected node entry, controlled transport text/attachment calibration, actual existing card approve button, expected100% after evaluation, and both rendered permission settings directions are tested. This precedes only the final evidence-retention-on-edit service fix, which is exercised by the final112-test command; no later UI changes.
4. Browser history is not hidden: first non-elevated helper hit Get-CimInstance access denied. Fixture corrections initialized aiAdvisor defaults through real host commit, hydrated installed UI, and decoded screenshot URL paths. A later run completed all behavior assertions then failed only unchanged helper cleanup (hookFailed, command timeout); it was not repeated unchanged hoping green. Visual inspection then found missing applied after.evaluation. Targeted RED was `undefined !== 60`; fix preserves validated evaluation in durable applied record, followed by GREEN and the latest complete browser pass above.
5. Final evidence edit audit added RED that editing a calibration lost sourceSnapshot.evidence (`Cannot read properties of undefined (reading references)`). Minimal editProposal preservation fixed it; final covering112/112 includes edit then approval then exact attachment-text assertion. No UI/source changes after that service fix except generated bundles/mobile copies.
6. Native real Java: `node --test --test-name-pattern='skill real Java|background persona' mobile/tests/ai-advisor-native.test.mjs` — **2/2**, exit0, 13267.8465ms. Tests execute actual Java policy for all22 tools/global/autonomous/plugin intersections and growth-tool rejection, plus actual protocol persona/safety prompt. Initial sandbox run timed out spawning Java; elevated isolated harness passed. Global user Java Preferences are disabled by the existing harness. This is not the full mobile regression.
7. `npm --prefix web run build:workspace` — exit0, final12.0MB bundle. Final build after evidence-retention fix took1115ms. Scoped tracked diff --check passed before final small service fix; syntax and covering suites parse the final module.
8. Actual desktop and390px PNGs: `web/test-results/skill-tree-advisor-desktop.png`, `web/test-results/skill-tree-advisor-mobile.png`. Agent and root inspected latest images: confirmed calibration shows suggested100%, computed100%, actual0minutes,20SP; no internal phase ID, clipping or invalid zero-as-missing. SVG controls remain accessible. Theme/font matrix and full cross-feature regression remain Task6.

Helper SHA256 unchanged: 102E5CA438298DADE768917E6E99E55C217CD5001248A274108525D0E202C3F7. Every browser fixture uses helper-owned mkdtemp Chrome, knowledgeFilesystem:false server, mocked auth/provider/vault, controlled transport and rejects actual native storage. No paid model, real credentials, personal browser, SQLite or user documents were used.

## Mobile source synchronization and build addendum

Important finding: `npm run cap:sync` alone only builds mobile/src/public. Earlier successful APKs still contained an October9 legacy951KB workspace runtime. They do NOT prove current skill UI assets. This was detected by comparing web runtime and packaged Android asset SHA256; no current-APK claim was made for those builds.

Root authorized the existing `mobile/scripts/sync-web-source.ps1` generation flow after preflight. `task-4-base/mobile-sync-preflight/manifest.json` records132 exact destinations,64 pre-existing files copied to matching relative backup paths with original hashes. It covers mobile/src/index.html, generated mobile/src/modules copies, mobile/public/scripts, vendor assets and knowledge-base.html. The script has no delete/move operation and does not target independent mobile/src/main.mjs, native bridge, codecs or repository/storage source. Original preflight backups were not overwritten on the final resync.

The hash-guarded sync command returned SYNC_OK, source HTML SHA25685304FABCB223CA20D85B6F439E1EEE3A6F7FEA6ED0EBB6AFD69D28FBC41AFC4,111 modules and9 scripts. It preserves its documented native bootstrap insertion and external font/pdf CDN transformations. Final evidence-retention service edit was followed by rebuilding the web bundle and rerunning this same source sync; final cap:sync/Gradle results will be appended below.

Earlier cap:sync had sandbox EPERM at Vite .vite-temp; elevated build/sync succeeded. Two automatic approval reviews timed out; tool-authorized single retries succeeded. No safety rejection remains. Standard Vite chunk/classic-script warnings and Gradle flatDir/path-check warnings were observed. No cleanup or helper edits were used to obtain passing commands.

Task5 still supplies the explicit KB resolver/picker bridge. Task6 owns final full web/mobile regression and backup/state-codec acceptance. This report does not claim those tasks or a user-device runtime test are complete.

## Supplemental read-permission fix after review freeze

Only `web/modules/skill-tree-advisor.mjs` and `web/tests/skill-tree-advisor.test.mjs` changed after the initial review source freeze (plus generated bundles/mobile copies). Root will create the supplemental diff against task-4-review-base; that snapshot was not edited.

The local archive card correctly shows affected route/successor titles, but its model-facing impact projection initially did not filter those titles by independent read capabilities. Targeted RED `node --test --test-name-pattern='model archive impact' web/tests/skill-tree-advisor.test.mjs` failed true !== false for leaked PRIVATE_ROUTE_TITLE. The projection now filters affectedRoutes by skill_route_read and dependentNodes by skill_node_read while preserving the local user's complete impact preview. Covering suite final **113/113**, exit0,3859.6479ms; focused skill suite now13 tests. This is a pure model-projection fix; no local UI rendering changed, so the latest successful browser/screenshot evidence remains applicable. Source is stable after this fix; regenerated asset/build evidence follows.

## Final current-asset build evidence

After the supplemental read-permission fix, final web build, hash-guarded web-source sync, and `npm --prefix mobile run cap:sync` all completed successfully. Final `gradlew -p android assembleDebug` completed with exit0, `BUILD SUCCESSFUL in 12s`, 217 actionable tasks:27 executed,190 up-to-date. Full outputs: task-4-cap-sync.txt and task-4-android-build.txt.

The web bundle, mobile/public/scripts bundle and Android assets/public/scripts bundle all have SHA256 `BC704EC207BF382138FDDA2BC0F3DE4CD28C4039CC13D25C8864F52110CA4E7F`. This proves the successful APK build packaged the current generated runtime, unlike the earlier stale-asset builds. No device installation occurred. task-4-mobile-generated.json records101 changed generated destinations and final hashes; original preflight backups remain intact. Source remains frozen pending independent review.
## Fix1 — independent review R1 / R2 / R3

Source is frozen for scoped re-review. Compared with task-4-fix1-base/manifest.json, only ai-advisor-service.mjs, skill-tree-advisor.mjs, skill-tree-advisor.test.mjs and the generated web runtime changed. No domain, UI, helper or Java changes. Original review snapshots and prior dirty work were preserved.

### R1 — model-time assessment binding

Added a trusted request baseline captured with the context before awaiting the model. Calibration and phase-target responses bind nodeId, active phaseId and skill revision to that baseline; selected skill references constrain the target. Current state is checked before preview insertion and at atomic approval, including the durable guard. Edits preserve this assessment metadata and cannot change the assessed node/phase or refresh a stale revision. Submitted text/attachments remain immutable.

RED: `node --test --test-name-pattern='R1 ' web/tests/skill-tree-advisor.test.mjs` failed both behavioral cases (`1 !== 0`): learning during the controlled model request still created a calibration, and a different node from the selected reference was accepted. The first test initially had an incorrect assertion against JSON-escaped message text; after correcting it to inspect message content, the recorded behavioral RED above was reproduced. A later test expectation was corrected to preserve legitimate SP earned by the concurrent learning, rather than expecting zero. GREEN: 2/2. Cases cover learning or target changes during actual transport.chat, no stale calibration persisted, original SP preserved, selected target mismatch, preserved assessment metadata, node/phase retarget edits rejected, stale editing and approval rejected. The unchanged successful calibration/evidence-edit tests also pass.

### R2 — durable task origin

Foreground task options and background result metadata now attach trusted proposal origin outside model arguments. Pending proposal edits preserve origin; settlement derives the originating job from persisted metadata and checks its current status through the skill service's durable authorization guard. Missing, cancelled or paused tasks cannot apply. A normally completed once job with its recorded lastRunAt can still receive a single user confirmation; completed jobs cannot autonomously apply fresh changes.

RED: `node --test --test-name-pattern='R2 ' web/tests/skill-tree-advisor.test.mjs` failed both cases with `Missing expected rejection.` GREEN: 2/2. Expanded final assertions exercise both calibration and accumulated-target proposals, cancellation and pause after receipt, origin survival through editing and normalization, cancellation at the durable boundary with no state publication, and normal once completion followed by successful confirmation and duplicate refusal.

### R3 — safe direct reads

All four skill read tools now use the same explicit entity/phase projection as context, then apply their optional ID filter. Readable structure, active phase and computed progress remain available; preserved legacy objects, selected reference snapshots and source/evidence payloads are excluded.

RED: `node --test --test-name-pattern='R3 ' web/tests/skill-tree-advisor.test.mjs` failed `true !== false` when a private marker leaked. GREEN: 1/1. The test covers all four object categories and node phases with legacy/reference/evidence markers, filtered IDs and absent IDs, while asserting active-phase ID, computed progress and target minutes remain present.

### Final Fix1 source verification

`node --test web/tests/ai-advisor-domain.test.mjs web/tests/ai-advisor-service.test.mjs web/tests/skill-tree-advisor.test.mjs web/tests/skill-tree-service.test.mjs web/tests/ai-advisor-background.test.mjs` — 118 tests, 118 pass, 0 fail, exit0, 4130.5796ms. Full output: task-4-fix1-tests.txt. Focused skill suite now has18 tests. Scoped `git diff --check` passed. Browser and native policy were not rerun because this round changed no rendering/Java; the existing actual browser/Java evidence remains limited to the earlier state and Task6 owns complete regression.

`npm --prefix web run build:workspace` — exit0,12.0MB,808ms. Hash-guarded mobile source synchronization returned SYNC_OK,111modules/9scripts; every previously generated destination matched its prior recorded hash before overwrite. Updated generated hashes are in task-4-fix1-mobile-generated.json; earlier manifests/backups were not overwritten. `npm --prefix mobile run cap:sync` — exit0; Vite built in7.27s, Capacitor sync3.205s. Full log: task-4-fix1-cap-sync.txt. Web, mobile/public and Android packaged runtime all share SHA256 `212630F1D9FEDA6C7EC9BDE8182919585F7C7DC7F796714F285035217902D846`.

The first sandboxed Gradle attempt failed before compilation: wrapper distribution download timed out. Full evidence is retained as task-4-fix1-android-build.txt. The authorized cached environment build is running; final result follows. No device installation, commit, push, cleanup, new credentials, helper change or subagent was used. Remaining scope: independent incremental review, Task5 KB bridge and Task6 full regression; assessment revisions are intentionally conservative, so any skill revision change asks for a new assessment.

### Fix1 final Android build

The cached-environment `gradlew -p android assembleDebug` completed with exit0, `BUILD SUCCESSFUL in 9s`,217 actionable tasks:27 executed,190 up-to-date. Full log: task-4-fix1-android-build-cached.txt. This follows the successful current-resource cap:sync and the matching runtime hashes above. No installation occurred. Source stays frozen for incremental review.
