# Task 5 — optional knowledge integration and full-state backup

Status: source frozen for independent review. Task5 focused behavior and browser checks pass. Full mobile regression is **96/97**, with the one existing web-sync return-function assertion identified below; no claim of full-suite GREEN. No commit, push, new worktree, installation, helper edit, user-data cleanup or real knowledge files used. Original Task5 baseline and Task4 mobile preflight backups preserved.

## Result and exact contracts

`web/modules/skill-tree-knowledge.mjs` exports:

```js
getSkillKnowledgeWorkspace() // lazy existing iframe; ready awaited, 20s bounded loading
createSkillTreeKnowledgeAdapter({source, skillTree, workspace?, isEnabled?})
// {isEnabled, disabledReason, subscribe, selectExisting, createAndLink,
//  removeReference, listReferences, renderReferences, resolveEvidence}
selectExisting({nodeId})
createAndLink({nodeId})
removeReference({nodeId, referenceId})
listReferences({nodeId}) // [{...savedRef, name:currentName, invalid:boolean}]
renderReferences(host,{nodeId}) // ignores detached/replaced hosts
resolveEvidence(ref) // {revision,text,docId,name,location,...} or unchanged quote snapshot
```

Default node references remain empty. Reading a node with no references never loads or scans its library. Knowledge actions recheck installation/enabled status and current node/revision after asynchronous workspace/picker work. Reference IDs and document IDs remain stable through name changes; missing/deleted sources remain saved references marked invalid when rendered. Unlink only removes the skill reference; it never deletes a document. List/get are scoped to selected links; the existing-doc picker lists only upon explicit user action.

Minimal public workspace additions in `knowledge-workspace.mjs`:

```js
knowledgeWorkspace.chooseSkillDocument() // existing library.list stable IDs
knowledgeWorkspace.createSkillDocument() // {id}, after durable ensureStored succeeds
knowledgeWorkspace.ensureSkillDocument(id) // retry durability, {id,revision}
```

The shared workspace owns both dialogs, not a new skill file store. Folder choices come from its native folders or its existing fileTree metadata/path. Creation calls existing `newNote(parentId,name)` and `fileTree.placeFile`, then existing `ensureStored`. No arbitrary disk directory is selected. Same-folder duplicate names are refused before creation. Dialogs mount in the visible parent document when the workspace iframe is hidden; use existing theme variables and SVG action icons, native modal close/cancel behavior, explicit center positioning and 16px narrow-screen margins.

Cross-store behavior is deliberately sequential: create and persist document, then link through the skill queue. A failed link retains `{documentId}` and its reference in the adapter's pending map; activating the same new+link action retries that document. A workspace durability failure carrying `error.documentId` also retains that ID. The workspace bridge supplies that ID if ensureStored fails after newNote returns. Concurrent activation of the same node shares one in-flight operation, preventing duplicate creation. Pending retry state lasts for this mounted adapter; successful documents remain durable independently. No source deletion rollback exists.

Knowledge revocation at the durable boundary uses Task4's existing trusted local API, without modifying service:

```js
service.atomicCommand(referenceCommand, capturedRevision, 'user', ()=>{}, authorize)
// authorize throws if current knowledge status is disabled
```

Only reference.add/remove commands use it here. The service checks skill status/revision, invokes authorization before queue commit, in the synchronous draft and its durable guard; the empty settlement adds no host state. The RED test originally showed knowledge disabled during commit still linked; the atomic authorization now rejects without publishing/linking and leaves the created document for retry. No model tool/schema, growth permission, wallet or Advisor settlement contract changed.

## Actual composer evidence freezing

Found and repaired a real integration gap: Task4's `submitEvidence` resolver was not used by `assess` → existing Advisor composer → uiApi.send. Root baselined `ai-advisor-runtime.mjs` and explicitly approved the narrow bridge.

`skill-tree-advisor.mjs` now exports `freezeSkillEvidenceReferences(references, resolveEvidence)` and `createSkillEvidenceSender(service,getResolver)`. Task4's adapter.submitEvidence reuses that same freezing helper. `ai-advisor-runtime.mjs` exposes trusted `setSkillEvidenceResolver(fn)` and shares one wrapped send function between public runtime.send and uiApi.send. Runtime-entry installs knowledge.resolveEvidence and mounts both knowledge and Advisor adapters together, preserving both integrations.

Only a message containing a skill-tree reference freezes explicitly selected knowledge-document / knowledge-quote attachments. Before awaits, all references, including the skill node/phase/revision, are cloned. The wrapper never refreshes that baseline after resolution; existing service conflict/permission checks still refuse stale submissions. Ordinary KB conversations retain their existing send path. Quotes retain their original snapshot unchanged; whole-document evidence reads only the selected ID, pages the current revision, and stores the extracted text/version/name/location as immutable existing text-file JSON attachments. Subsequent calibration retains those exact files through the existing Task4 service. No default whole-library retrieval or association is introduced.

Real browser test opens the existing runtime composer with selected skill, old quote and selected whole doc, then clicks `#ai-advisor-send`. A controlled mock native AI transport avoids real credentials/network/model use. The persisted user message contains two frozen files: the old quote text and new whole-document text. This tests the runtime wrapper used by actual UI, not only the direct adapter helper.

## Backup and codec

New pure `web/modules/skill-tree-backup.mjs` exports `validateSkillTreeBackup(state)`. It invokes existing `validateSkillTreeData` whenever authoritative skillTree exists and checks precise/pending session allocation field shapes, IDs, finite nonnegative minutes and pending total conservation. Legacy backups without skillTree remain accepted.

`timetable-importers.readImportBackup` calls this validator before returning preview data, so the unchanged data-management restore rejects malformed authority before writing the guard or invoking replacement. The actual restore test counts zero writes. Existing complete backup serialization already retains unknown fields and remains unchanged.

`mobile/src/state-codec.mjs` validates input at normalizeState entry. It imports the same pure validator directly from `../../web/modules/skill-tree-backup.mjs`, avoiding a stale generated modules copy. This adds a cross-directory build dependency, verified with actual mobile Vite builds. state_meta already preserves skillTree and the global wallet; it is not expanded into a second native authority. Session records preserve skillAllocations and pendingSkillAllocation. Rows-to-state also reaches validation through normalizeState.

Round-trip evidence creates real nonempty allocations, SP contributions, confirmed calibration evidence, milestone claims, access grants, a personal template and a next phase using the actual service/domain, then compares the entire skillTree and wallet after web preview and native row round-trip. Old-format input is actually initialized twice and checked for one migration and unchanged wallet. A malformed skillTree and negative session allocation are rejected by web restore and actual codec before mutation.

## Verification

Final retained logs are in this directory. Exact commands below; PowerShell output redirection does not alter the command being tested.

| Command | Actual result |
| --- | --- |
| `node --test web/tests/skill-tree-knowledge.test.mjs web/tests/skill-tree-backup.test.mjs` initial RED | 1 pass / 3 fail, exit1, 653.6007ms; malformed authority wrongly accepted, missing adapter export |
| `node --test --test-name-pattern='double activation' web/tests/skill-tree-knowledge.test.mjs` RED | 0/1, exit1; second simultaneous operation failed after duplicate create |
| Knowledge durable revocation targeted RED | 3 pass / 1 fail, exit1, 989.838ms; missing expected rejection |
| Runtime sender initial targeted RED | 2 pass / 1 fail, exit1, 371.7556ms; missing sender export |
| `node --test web/tests/skill-tree-knowledge.test.mjs web/tests/skill-tree-backup.test.mjs web/tests/knowledge-library.test.mjs web/tests/timetable-importers.test.mjs` final | **24/24**, exit0, **234.0758ms**, task-5-focused-tests.txt |
| `node --test web/tests/skill-tree-knowledge-browser.test.mjs` final elevated isolated Chrome | **1/1**, exit0, **8181.8306ms**, task-5-browser-tests.txt; all assertions and unchanged helper cleanup completed |
| `node --test web/tests/data-management.test.mjs` elevated | **14/14**, exit0, **10464.4578ms**, task-5-data-tests.txt; real DOM restore/preview/failure/mobile regression included |
| `node --test mobile/tests/state-codec.test.mjs` | **3/3**, exit0, 247.1061ms; additional actual skill codec assertions are in Task5 backup tests above |
| `node --test web/tests/skill-tree-advisor.test.mjs` final after helper extraction | **18/18**, exit0, **2529.4625ms**, task-5-advisor-tests.txt |
| `npm --prefix mobile test` sandbox first | **92/97**, exit1, 509294.833ms; 5 failures. Output was truncated and not retained as a complete log; no assertion that all were environmental |
| `npm --prefix mobile test` subsequent elevated, only after first had exited | **96/97**, exit1, **150252.0698ms**, full task-5-mobile-tests.txt |
| `npm --prefix web run build:workspace` final product source | exit0, 12.0mb bundle, 733ms |
| existing guarded `mobile/scripts/sync-web-source.ps1 -ExpectedSourceHash 85304FABCB223CA20D85B6F439E1EEE3A6F7FEA6ED0EBB6AFD69D28FBC41AFC4` | exit0, SYNC_GUARD_OK / SYNC_OK, 113 modules / 9 scripts |
| `npm --prefix mobile run build` after final source sync | exit0, **5.40s**, task-5-mobile-build.txt; 43 modules transformed, cross-directory codec validator bundled |
| syntax and scoped tracked git diff --check | exit0; only normal LF/CRLF warnings |

The one final mobile failure is **ai-web-sync.test.mjs:90**, “web sync refreshes the knowledge page with a valid mobile return while preserving opener focus”: line94 expects a `function goBackToCockpit()` in the current knowledge page. The current page uses its module home action and has no such function. Neither page nor test was changed by Task5. Exact assertion: `synced current page exposes its actual return action`. This remains a concrete Task6 regression investigation, not hidden by a GREEN claim.

Browser execution history: initial non-elevated helper failed Get-CimInstance access. Elevated actual scenarios passed. After adding duplicate-name coverage, one fixture accidentally awaited the modal promise before clicking it and timed out (122942ms); corrected to a nonblocking assignment. The next fixture expected null on cancel while existing create API returns undefined; corrected expectation. Final full behavior run passed. A separate early data-management attempt using a negative-lookahead name filter still ran both browser cases and had 12/14 with CIM access errors; the complete elevated14/14 above supersedes it. Helper code was never changed.

Screenshots inspected: `web/test-results/skill-tree-knowledge-desktop.png` and `web/test-results/skill-tree-knowledge-mobile.png`. They now show the **actual skill-tree button** opening centered new-document/location UI (1280px and390px). Earlier fixture screenshots had a time-table background and top-left dialog; root review identified the host CSS positioning issue, repaired by explicit modal positioning. Final screenshots are from the final passing product source and show no clipping. Existing parent theme variables and semantic SVG cancel/create controls are visible. Full theme/font/UI matrix remains Task6.

All browser storage is isolated helper-owned mkdtemp profile/IndexedDB. The server uses knowledgeFilesystem:false and mocked auth/provider/vault. Native primary storage is explicitly refused before fixture writes; later native Advisor transport is a controlled test object only. No user library, SQLite, paid model, credentials or device used. Helper SHA256 unchanged: `102E5CA438298DADE768917E6E99E55C217CD5001248A274108525D0E202C3F7`.

## Exact changed files and generated assets

Compared against root's Task5 baseline81 (not Git main, which already contains extensive work), changed existing source:

- web/modules/knowledge-workspace.mjs
- web/modules/learning-workspace-runtime-entry.mjs
- web/modules/ai-advisor-runtime.mjs (root-approved additional baseline)
- web/modules/skill-tree-advisor.mjs (root-approved freeze helper extraction only)
- web/modules/timetable-importers.mjs
- mobile/src/state-codec.mjs

New source/tests:

- web/modules/skill-tree-knowledge.mjs
- web/modules/skill-tree-backup.mjs
- web/tests/skill-tree-knowledge.test.mjs
- web/tests/skill-tree-backup.test.mjs
- web/tests/skill-tree-knowledge-browser.test.mjs

Generated: web/scripts/learning-workspace-runtime.js; corresponding mobile/src/modules copies (including the two new modules), mobile/public/scripts/learning-workspace-runtime.js, and existing script's index/knowledge/vendor destinations. `task-5-mobile-generated.json` records guarded destinations and resulting SHA256; original Task4 preflight manifest/backups were not overwritten. Guard combined original preflight hashes with Task4/fix1 generated hashes and refused any drift before copying. Web/mobile-public bundle SHA256 matches: `137B0133250AC41F27C017266F7A64B01C4DB7315C643BBE5C38B9C86D09C0B0`.

This report and task-5-*-tests.txt / task-5-mobile-build.txt are review artifacts. No Java, domain/service, skill UI/graph, browser helper, independent native main/bridge, or source HTML edit. No cap:sync/Gradle/device installation claimed in Task5; final packaged APK/current-assets acceptance belongs to Task6. Functional native disk creation still follows existing native workspace code; this task's fresh real-browser creation evidence is isolated browser IndexedDB, not a device filesystem test.

## Fix1 — independent review I1 / I2 / I3

Status: all three requested behavior fixes implemented and source frozen for limited re-review against `task-5-fix1-base/manifest.json`. This section supersedes the earlier statement that Advisor service/native workspace were unchanged. They were explicitly authorized and baselined for these findings. No controller/stop code, model schema, domain growth, UI/graph, helper, Java or codec edit in Fix1. No full mobile-suite rerun, cap:sync, Gradle, installation or commit.

### I1 — cancellation covers asynchronous evidence preparation

Added trusted local `advisor.captureSendGuard()` to the actual service. It captures the existing cancellation generation and active conversation and returns a synchronous assertion. It is not serialized or exposed as a model tool. Existing Stop/close/dispose/config-change actions already advance that generation. A conversation switch is also rejected when preparation finishes. Neither the service controller nor stop implementation was changed.

Both `createSkillEvidenceSender` and direct adapter.submitEvidence capture this guard before freezing and assert it after the await, before service.send. Thus a resolver finishing after cancellation cannot create a fresh request. Preparation can finish its local extraction, but its result cannot persist or reach transport. This retains the originally selected node/phase/revision rather than refreshing it.

Actual-service deferred-resolver tests cover stop, dispose, configuration change and conversation switch: each rejects with AbortError and has **zero transport calls / zero messages**. The browser test uses the actual runtime composer, starts a deferred selected-document resolver, clicks its actual “关闭窗口” button, then resolves the extraction; no additional chat request or message is created.

### I2 — immutable files retain knowledge authorization

Frozen text-file references now retain `sourcePluginId:'knowledge-base'` and `sourceDocumentId`. Quote text/version is still cloned unchanged without rereading the document. The actual service preserves this provenance through its file normalization and rejects it when knowledge or plugin-data permission is unavailable. User messages also retain contextPluginIds at their first persistence, so a failed/cancelled frozen reference cannot lose its history permission provenance.

Service send uses an `assertReferenceAccess` closure and passes it to the existing commit queue through a minimal optional `commit(mutator, authorize)` guard. It is checked in the synchronous mutation and at the durable guard, and rechecked around request awaits and before model/tool transport. The existing knowledgeInvolved path recognizes the frozen-file marker. This prevents a source being authorized at the wrapper but revoked while service.send waits for disk or attachment work. Failure-status bookkeeping still uses the ordinary commit path so an already-created request can be marked failed/cancelled without reauthorizing disclosure.

The knowledge resolver also rechecks current enablement after library.get and after every library.read await. No library lookup is introduced for old quote snapshots. Two further service regressions caught authorization gaps after the sixth tool-round commit and after the final answer commit before conversation-title generation. Those transports now assert current request authorization before starting.

Evidence: quote-only attachment with disabled KB rejects without rereading it; revocation during whole-document read rejects the resolver result; revocation during the actual send's durable wait produces zero transport calls and zero messages. The six-round test permits six already-authorized model calls and forbids the seventh summary call. The title test permits the already-authorized answer call and forbids its later title call after revocation.

### I3 — all post-create failures retain the document ID

The existing native `createNote` now attaches its newly allocated stable document ID to errors from persistence and refresh (including render invoked by refresh) after physical file/save succeeds. `newNote` similarly propagates its ID if the later editor render fails. `createSkillDocument` catches around the entire newNote/placement/durability sequence and propagates the known ID. A small workspace-local pending-placement map retains the user's chosen existing folder; ensureSkillDocument retries that placement and durability for the same document before linking, then clears the placement intent.

No file deletion, second file/save, alternate file store or new directory chooser was added. Native mock tests exercise actual initializeNativeKnowledgeFiles with mocked local request transport and separately fail persist, refresh and render after file/save. Adapter retry succeeds with the same ID, one physical-save request and a durable record. The actual isolated-browser workspace additionally fails fileTree.placeFile after newNote and verifies retry creates one document and links its original ID.

### Fix1 exact verification

| Command / artifact | Actual result |
| --- | --- |
| `node --test web/tests/skill-tree-knowledge-lifecycle.test.mjs web/tests/skill-tree-knowledge-native.test.mjs` initial RED | 0/10, exit1, 1142.9676ms, task-5-fix1-red.txt; seven real lifecycle/auth regressions were missing expected rejection. The first native mock lacked restoreMetadata and was corrected before relying on its RED evidence |
| `node --test web/tests/skill-tree-knowledge-native.test.mjs` corrected native RED | 0/3, exit1, 720.5814ms, task-5-fix1-native-red.txt; actual post-create errors lacked documentId |
| `node --test --test-name-pattern='after final commit\|after sixth' web/tests/skill-tree-knowledge-lifecycle.test.mjs` RED | 0/2, exit1, 938.7101ms, task-5-fix1-transport-red.txt; title calls2 instead of1, summary calls7 instead of6 |
| Final `node --test web/tests/skill-tree-knowledge-lifecycle.test.mjs web/tests/skill-tree-knowledge-native.test.mjs web/tests/skill-tree-knowledge.test.mjs web/tests/skill-tree-backup.test.mjs web/tests/skill-tree-advisor.test.mjs web/tests/ai-advisor-service.test.mjs` | **73/73**, exit0, **5089.5088ms**, task-5-fix1-tests.txt; final source including both late transport guards |
| `node --test web/tests/skill-tree-knowledge-browser.test.mjs` elevated | All actual product assertions completed; command **exit1**, TAP0pass/1fail solely **hookFailed: Isolated Chrome process tree did not exit**, **42037.3865ms**, task-5-fix1-browser-tests.txt |
| `npm --prefix web run build:workspace` final | exit0, 12.0mb, **1729ms**, after final73-test GREEN |
| existing guarded source sync | exit0, FIX1_SYNC_GUARD_OK / SYNC_OK;113 modules /9 scripts, existing source hash85304FAB... unchanged |
| syntax checks for service/advisor/workspace/native workspace and tracked scoped diff --check | exit0, only ordinary LF/CRLF warning |

Browser fixture diagnostics prove close left calls `["chat"]` and messages `["成果提交","已接收成果"]` unchanged. Its subsequent placement-failure retry and invalid-link assertions also completed before the final diagnostic. Earlier runs counted all native actions and failed because independent `syncBackground` added one; diagnosis separated chat transport from background sync rather than changing product behavior. The final run uses chat counts and reaches the completion diagnostic. It was not rerun unchanged to gamble for successful helper cleanup. Helper SHA256 remains `102E5CA438298DADE768917E6E99E55C217CD5001248A274108525D0E202C3F7`. Helper cleanup and the already-recorded mobile96/97 exit remain Task6 items.

The browser behavior run precedes only the last two service transport authorization guards, which were then reproduced RED and included in final73/73. No UI layout changed in Fix1; its retained desktop/390px PNGs are refreshed from this same browser fixture before cleanup. Native failure tests mock every knowledge endpoint and use in-memory records; no actual filesystem/device/user document is used.

Fix1 changed existing source: `web/modules/ai-advisor-service.mjs`, `web/modules/skill-tree-advisor.mjs`, `web/modules/skill-tree-knowledge.mjs`, `web/modules/knowledge-workspace.mjs`, `web/modules/knowledge-native-workspace.mjs`. Existing tests changed: `web/tests/skill-tree-knowledge.test.mjs` (stub supplies the new trusted guard), `web/tests/skill-tree-knowledge-browser.test.mjs` (actual close/placement failure). New tests: `web/tests/skill-tree-knowledge-lifecycle.test.mjs`, `web/tests/skill-tree-knowledge-native.test.mjs`. Generated web runtime plus corresponding mobile module/runtime copies were synchronized. Other source files in the Fix1 baseline remain unchanged.

`task-5-fix1-mobile-generated.json` records the new generated hashes. Guard compared every destination with task-5-mobile-generated.json before copying; no drift was found and no previous inventory/backup was overwritten. Final matching web/mobile-public runtime SHA256: `29732777E4A4FCCC97C48D18588BD9D8CF0F738E17DBA741CC1ED59FD6099C1D`. Final cap/Gradle/current-APK acceptance remains Task6.
