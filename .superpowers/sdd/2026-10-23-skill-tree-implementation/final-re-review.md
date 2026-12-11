- **I1 — Preserve original cancellation across autonomous batches: ADDRESSED.** `web/modules/ai-advisor-service.mjs:191,198,200,221–229,346,360–361` now checks the originating request/poll generation before each skill operation and carries it through `settleSkill` into the existing atomic durable guard. Foreground AbortError propagates; background cancellation also exits through the original ticket check. Independent user approval retains its own generation semantics. The four cases in `web/tests/skill-tree-final-fix.test.mjs:6–16` cover foreground/background stop-after-first and stop-during-second-durable-wait. The existing approval/revocation cases remain in the recorded 78-test run.
- **I2 — Correct bound-phase approvals and complete target impacts: ADDRESSED.** `web/modules/ai-advisor-cards.mjs:17–20` resolves `command.phaseId`/argument binding; `web/modules/skill-tree-projections.mjs:11–17` otherwise uses the before node's active phase. `phaseSummary` computes separate real/SP/calibration amounts, progress and remaining contribution capacity. `phaseImpact` adds the reward delta and newly granted eligibility; the manual target dialog consumes the same projection at `web/modules/skill-tree-ui.mjs:133–137`. Actual card tests cover the second phase, and the pure target-reduction case verifies 10%→100%, 20 SP, 18 remaining minutes and successor eligibility against the applied mutation (`skill-tree-final-fix.test.mjs:27–35`). The final styled screenshots show the real Advisor layout and lower consequences at 390px. The screenshot case awards 15 SP because that fixture already claimed its second-stage 50% reward; this correctly differs from the separate 20-SP pure fixture.
- **I3 — Historical phase investments and claims: ADDRESSED.** `web/modules/skill-tree-ui.mjs:151–174` renders expandable phase-specific totals, contribution/source/date rows and both claim states independently of the active phase. Migration baselines explicitly avoid inventing original source/date information or new payouts. `skill-tree-final-fix-browser.test.mjs:16–22,40–49` exercises real 240-minute learning, 180 SP-equivalent minutes, 180 calibration minutes, both claims and a new stage; the later real reload retains both phases. Viewed final readable/rewards screenshots show all three quantities and the 5/15 SP claims without horizontal clipping. The browser test asserts history before reload and retained phases after reload; it does not separately reassert every rendered historical row after reload, so the evidence should not be described more broadly.
- **I4 — Recover failed document linking without duplicate creation: NOT ADDRESSED completely.** The main recovery path is repaired under the root's explicit ruling: `web/modules/skill-tree-knowledge.mjs:14,18–20` directs the user to existing-document selection; `web/modules/knowledge-workspace.mjs:183–206` persists a web document before placement and tries to retain creation failures. The actual reload/picker, placement, native catalog/physical-file recreation and same-instance ID retry tests substantiate these paths. No independent recovery store is required. However, the new current-page-only recovery state is discarded from the pending entry, and a second retry while storage is still unavailable falsely says the document is retained. The precise remaining Important finding and executed reproduction are below.
- **I5 — Open linked documents from a node: ADDRESSED.** `web/modules/skill-tree-knowledge.mjs:25–57` adds a semantic document button, accessible name/title and separate SVG remove action. `openReference` checks enabled/node state around asynchronous workspace access, resolves the document, uses the existing `select`, and switches to the existing knowledge page. Invalid references are disabled. `skill-tree-final-fix-browser.test.mjs:61–74` checks click and native Enter activation from a locked node, selected ID/active page, and removal of open controls after disabling the plugin. The new offline packaging repair also makes the underlying knowledge page modules/styles available in the packaged application.
- **M1 — Empty prose versus absent numeric target: ADDRESSED.** `web/modules/skill-tree-ui.mjs:180` now says “尚未填写阶段说明”; growth/eligibility semantics remain unchanged. No numeric-target behavior is altered.
- **M2 — Cwd-dependent evidence destinations: ADDRESSED.** The acceptance, graph-layout, host and UI browser tests import `fileURLToPath` and resolve screenshots/matrix paths from `import.meta.url`. Old evidence is retained. The four changed files no longer derive these outputs from the process working directory.
- **M3 — Dense touched UI/tests: ADDRESSED within the requested maintenance scope.** Phase history and impact projection are extracted into readable functions, reference opening/rendering is separated, and touched detail groups and the four named browser tests are split into statements. Some older dense UI/CSS remains, but this optional finding does not require an unrelated stylesheet rewrite. To verify the final formatting did not alter tests, I parsed/minified each old/current test with the existing esbuild library, reversing only the intended URL-path changes and added import: all four produced identical parsed output. This also confirms that the repaired semicolon-comment formatting did not introduce executable fragments.

## New Breakage / Remaining Defect in the Fix Diff

- **Important [P2], I4 residual — Do not claim durable retention on a repeated failed retry.** `web/modules/skill-tree-knowledge.mjs:18–20`; associated producer `web/modules/knowledge-workspace.mjs:195–205`.
  - The first failed creation correctly returns `recoveryRequiresCurrentPage:true` when the web document could not be stored. The adapter displays “资料尚未保存，请保持此页面打开…” but caches only `{id}`. On the next `createAndLink` attempt, the pending branch skips creation. If `ensureSkillDocument` still fails, the unconditional catch at line 20 instead says “资料已保留…选择已有资料…”. There has been no successful durable write between those messages.
  - **Actual reviewer reproduction:** invoked the current exported adapter twice in one instance with creation returning `{documentId:'unsaved', recoveryRequiresCurrentPage:true}` as an error and `ensureSkillDocument` continuing to throw a quota error. Call 1: “资料尚未保存，请保持此页面打开，恢复存储空间后重试‘新建资料并关联’。” Call 2: “资料已保留，关联未完成。请用‘选择已有资料’选择该资料恢复关联；新建会创建另一份资料。” Creation count remains one. The error behavior follows the actual workspace producer and adapter branches; this was an isolated in-memory reproduction, not a new browser suite or a claim of executing real quota failure on a device.
  - **Impact:** the remaining document may exist only in the current page. The second message removes the instruction to keep it open and asserts preservation, so a user can reasonably close/reopen expecting to select it, then find it absent. This is an inaccurate recovery guarantee in the original I4 scope, not a demand for durability when storage is unavailable. The repaired normal durable-document/picker path is otherwise valid.
  - **Existing test gap:** `web/tests/skill-tree-final-fix-placement-browser.test.mjs:18–26` restores `IDBObjectStore.put` immediately after the first failure. It proves same-ID success after recovery, but never repeats an attempt while the storage failure persists.
  - **Narrow correction:** retain the unsaved/current-page-only state with the pending ID, preserve the corresponding message on every failed ensure, and clear that state only after `ensureSkillDocument` succeeds. If the subsequent link fails after successful storage, then the “选择已有资料” message is appropriate. A regression should cover two consecutive failed ensures followed by success, with one document and no premature retained claim. This does not change the approved existing-catalog recovery architecture or require a new schema/store.
- **Other new Critical/Important breakage in the reviewed fix diff: none found.** No further review loop or broader feature review was opened.

## Packaging Change Check

- **Necessary and appropriately scoped:** `mobile/scripts/sync-web-source.ps1:48–56` copies the source module directory, including CSS, and existing local assets into the public tree without changing the Vite/native codec architecture. The pre-fix missing-module/CSS failure directly prevented I4/I5's knowledge UI from booting offline, so copying only matching knowledge HTML was insufficient.
- **Path/copy behavior checked:** destinations derive from the existing resolved destination root; source modules/assets derive from the existing web source root. The addition copies repository resources, does not delete/move user files, and preserves relative asset paths. The existing vendor-copy pass is redundant for files now included by the full assets copy, but copies the same source bytes and is not a functional blocker. The current flat modules layout contains the 115 expected module/CSS files.
- **Guarded execution evidence checked:** the task-specific `final-fix-source-sync.ps1` checks the prior manifest and packaging preflight before invoking the formal sync, uses immediate `$?`/Stop semantics, then verifies every copied source SHA before recording the destination manifest. The 431-destination / 306-resource record and the root's independent cross-layer hash verification support the final copy. I did not re-run a mutating sync/build.
- **Actual packaged behavior checked against tests/logs:** `skill-tree-final-fix-packaging-browser.test.mjs:10–45` reads the actual `mobile/www` dependency paths, follows relative static and dynamic dependencies, rejects unclassified bare startup imports, and serves the packaged page offline. Its second case saves/reloads/opens the same document and actually parses a bundled DOCX. `final-fix-packaging-verified.txt` records 2/2 pass. This validates the relevant knowledge path, not every deferred attachment feature.
- **Current APK identity independently checked:** 42,922,022 bytes, SHA256 `57160cb6da4d0fe770bdb99d86572dabdeeaaf5c64a72d14f3f92bc501b37f73`, matching the report. Final Gradle log records success in 26 seconds, 217 tasks. Native codec is unchanged according to the frozen evidence. No device installation is inferred.

## Checks and Evidence Boundaries

- Read the requested `re-review-prompt.md`, full fix report, 18-file / 267,488-byte repair package and manifest. The fix package is relative to the original reviewed candidate plus the pre-edit sync-script snapshot, not Git HEAD. Existing-file diffs were read in bounded normalized passes; generated runtime was evaluated through its source/build/hash evidence. No unrelated source review was restarted.
- Recalculated the 18 current candidate file hashes against `final-fix-review-base/manifest.json`: **18 checked, zero drift**.
- Confirmed raw log tails: `final-fix-focused-final.txt` **78/78**, `final-fix-browser-regression.txt` **8/8**, `final-fix-final-screens.txt` **4/4**, `final-fix-packaging-verified.txt` **2/2**. These overlap and are not summed as unique tests. The intermediate `final-fix-browser-final.txt` remains **7/8, one failure**; the strengthened/corrected packaging tests subsequently cover the failed dependency-check path rather than erasing that attempt.
- Viewed final `history-readable`, `history-rewards`, `approval-styled` and `approval-consequences` screenshots. Actual styled narrow-screen content and the complete lower history/reward sections were inspected; early unstyled/top-only captures were not substituted.
- Ran only the specific two-attempt I4 in-memory counterexample and read-only esbuild formatting comparison. No product tests/suites, browser suites, build or sync commands were repeated. Product source, tests, application state, Git metadata and prior reports were not modified; only this re-review report was written.

## Out-of-Scope Observations / Known Limits

- No newly discovered defect entirely outside the repair diff is being used to block this round.
- The documented raw standalone Advisor Office attachment/file-generation bare-import branches remain an existing boundary. The packaged browser knowledge extraction path uses the tested local bundle; embedded Advisor uses its host runtime. Local dependency existence plus DOCX success is not proof that all standalone deferred Office/file tools work. This was disclosed, not newly introduced by copying the missing modules/assets, and is not expanded into this repair scope.
- The historical full web result remains **1056/1088, 32 failures, exit 1**. The previous 32 targeted passing records resolved 22 original failures; the ten remaining Windows/style/pre-feature product failures are still unresolved. This re-review does not treat attribution as GREEN or request unrelated product repairs.
- Historical mobile **97/97** and skill **96** counts predate this repair wave. They are not current full-suite results. Current evidence is the focused tests, final packaging checks and rebuilt APK above.
- No physical-device filesystem/background/touch acceptance, real external model/provider execution, commit, push, merge, release or cleanup is claimed or authorized.

## Verdict

- **Fix round: Findings remain open — I4 only**, the repeated-storage-failure preservation message at `skill-tree-knowledge.mjs:18–20`. I1, I2, I3, I5 and M1–M3 are addressed; no other new Critical/Important defect was found in the repair diff.
- **Technical readiness: not fully ready until that narrow I4 residual is corrected.** The approved existing-document recovery approach and the additional offline packaging fix are otherwise supported. Closing this residual would close the feature-review findings; it would still not make historical full-regression J/Q34 GREEN.

## Minimal Executed I4 Reproduction

```js
import {createSkillTreeKnowledgeAdapter} from './web/modules/skill-tree-knowledge.mjs';
let creations = 0;
const snapshot = {enabled: true, revision: 0,
  data: {nodes: [{id: 'n', references: []}]}};
const service = {
  readSnapshot: () => structuredClone(snapshot),
  atomicCommand: async () => { throw Error('unexpected link'); }
};
const workspace = {
  createSkillDocument: async () => {
    creations++;
    const error = Error('quota');
    error.documentId = 'unsaved';
    error.recoveryRequiresCurrentPage = true;
    throw error;
  },
  ensureSkillDocument: async () => { throw Error('quota still full'); },
  library: {reference: async () => { throw Error('unreachable'); }}
};
const adapter = createSkillTreeKnowledgeAdapter({source: {}, skillTree: {service},
  workspace: async () => workspace, isEnabled: () => true});
for (let attempt = 1; attempt <= 2; attempt++) {
  try { await adapter.createAndLink({nodeId: 'n'}); }
  catch (error) { console.log(attempt, error.message); }
}
console.log('creations', creations);
```

- **Observed:** first message warns the document is unsaved and to keep the page open; second says it has been retained and to choose existing material; `creations 1`. No durable store ever succeeded in the fixture.
