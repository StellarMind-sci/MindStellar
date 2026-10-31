# Skill tree — whole-feature final review

Date: 2026-10-23. Verdict: **Needs fixes / not ready**. Five Important findings and three Minor findings below. This is a technical review, not Git, release, or device-install authorization.

## Review scope and method

Read the final brief first, then the canonical design and implementation plan, the complete 68-file / 1,187,753-byte snapshot package, manifest, acceptance A–J / Q1–Q36 mapping, progress ledger, Task 6 report and Task 6 review. The package compares preserved pre-edit snapshots with the candidate; the already-dirty checkout's Git HEAD diff is not the feature boundary. Existing-file semantic diffs were read in bounded passes after normalizing line endings; new files were read in full. Surrounding source was checked for specific integration questions. No helper reviewers were used.

Reviewed domain/migration, transactions and host learning/log revisions, graph and forms, permissions and Advisor application, knowledge creation/evidence, backups/codec/native policies, test infrastructure and final validation. Inspected the actual desktop-dark, mobile-large-font and corrected large-font graph screenshots. Read the raw completed web/mobile test tails and build-exit/hash records; independently recalculated the current web runtime, knowledge page and APK hashes.

Only this review file was written in the checkout. Product source, tests, real application data and Git state were not edited. The additional functional reproductions used disposable in-memory states, controlled transports and Node stdin. No existing suite was rerun. A focused Chrome rendering attempt could not complete because the sandbox denied the Windows owned-process CIM query; its failure is not product evidence. The card finding below is supported by executing the exact pure selector from the current source and inspecting its renderer, rather than claiming that failed browser attempt passed.

## Strengths

- The domain/service/host separation is effective: pure mutations validate a disposable aggregate; one service queue combines learning records, allocation revisions, rewards and durable publication. The final host paths preserve failed-save focus/log input and explicit pending phase reassignment instead of silently losing real time.
- Core accounting matches the approved contract: default 18 minutes per SP and 30% cap, separate real/SP/calibration amounts, stage-scoped 5/15 milestone claims, retained acquired eligibility, and user-only next-stage activation. Migration preserves the old material and wallet, avoids replaying sessions or awarding migration windfalls, and quarantines invalid relations for explicit repair.
- Structural Advisor tools use an allowlist and the same atomic service rather than granting arbitrary aggregate writes. Calibrations and accumulated-target changes require confirmation; phase/revision/evidence/job checks are substantial. Frontend and Java policy changes are included rather than deferring native permissions.
- Optional knowledge integration uses explicit selection, versioned evidence and existing creation/storage flows. Native partial-create document IDs now survive the tested post-file failure paths. Backup validation and Android codec coverage protect the aggregate before replacement.
- Evidence distinguishes assertion failures, cleanup/startup failures, interruptions, targeted recoveries and pre-feature defects. Real rendered interaction tests, reloads, theme/font variants and build/hash evidence are much stronger than source-string-only acceptance.

## Issues

### Critical (Must Fix)

None found at Critical severity. The cancellation defect is high-priority P1 under Important; it permits unwanted persisted structure changes after cancellation but the reproduced changes remain recoverable.

### Important (Should Fix)

#### I1 — [P1] Preserve the originating cancellation generation across every autonomous skill operation

- **Files:** `web/modules/ai-advisor-service.mjs:190`, `:197`, `:220–238`, `:343–357`.
- `send()` checks the request before its general tool-read loop, but its separate skill loop has no request guard at each iteration and passes no original guard into `settleSkill`. `settleSkill` captures the *current* `generation` at line 223. The background loop has the same fresh-generation problem. If `stop()` happens after the first skill commit, the next operation treats the post-stop generation as its valid starting generation and persists it. The eventual AbortError is too late.
- **Actual reproduction, both entry points:** return two authorized `skill_node_create` calls (`first`, `second`) in one model result; call `advisor.stop()` from `source.refresh` immediately after `first` is committed. Both `advisor.send(..., {autonomous:true})` and `advisor.pollBackground()` report `AbortError`, yet stored node IDs are `["first","second"]` and both proposals are `applied`. This is not a claim that already-committed work must roll back; the defect is the later operation starting after cancellation.
- **Fix:** pass the original request/poll generation or guard into `settleSkill`, check it before every operation, and include it in the durable atomic guard. Propagate cancellation rather than converting it into an ordinary rejected tool and continuing. Preserve independent user approval behavior. Cover foreground and background batches, including cancellation while the second command waits for persistence.
- **Plan:** E/F and the explicit stop/dispose/cancellation guarantees carried through Tasks 4–5.

#### I2 — [P2] Show the bound current phase and the complete target-change impact in Advisor approvals

- **File:** `web/modules/ai-advisor-cards.mjs:17` (rendered through `:49–53`).
- For `skill_calibrate` and `skill_phase_target`, the before entity is selected with `phases.find(p => p.nodeId === a.nodeId)`. Phases are retained in creation order, so after opening a second phase this shows the first historical phase. The proposed operation itself is correctly bound elsewhere; the user is being asked to approve using the wrong comparison.
- **Executed selector reproduction:** node `n` has `activePhaseId: phase2`, historical `phase1` goal “已完成第一阶段”, target 600, and current `phase2` goal “当前第二阶段”, target 120. A proposal bound to `phase2` changing its target to 60 produces before `{id:"phase1", goal:"已完成第一阶段", targetMinutes:600, completed:true}`. The before panel therefore claims 600 → 60 instead of 120 → 60.
- The same branch reduces the after preview to arguments, resulting progress, actual minutes and wallet. It omits remaining SP contribution capacity and newly eligible successor nodes. The changed total wallet can be compared manually, but an explicit newly settled reward delta is also clearer. Unlike the manual target dialog (`skill-tree-ui.mjs:127–135`), this approval surface does not show all the consequences the user must confirm. There is no hidden full-impact view: `details()` only renders the selected entity and known labels.
- **Fix:** identify the bound phase by phase ID/activePhaseId and render before/after progress plus newly settled rewards, remaining SP-equivalent capacity and eligibility changes, preserving existing grants. Reuse one impact calculation/projection for manual and Advisor target confirmation where practical. Test second-stage target and calibration cards and a target reduction that awards SP and unlocks a successor.
- **Plan:** E, design §4.2/§6 and the §8 “修改当前阶段目标” row explicitly require these impact previews.

#### I3 — [P2] Expose historical phase investments, calibration and reward records

- **File:** `web/modules/skill-tree-ui.mjs:152`.
- The “历史” group renders only each phase's goal, target hours and completed flag. The separate “投入与阶段” group evaluates only `activePhaseId`. Once the user starts the next phase, the previous phase's real minutes, SP-equivalent contribution, calibration adjustment and claimed milestones can no longer be inspected in the skill detail. The data remains stored, so this is missing user access rather than data destruction.
- **Impact:** a core purpose is understanding where growth came from, and stage rollover is explicitly supposed to move those distinctions into history. Generic learning logs cannot explain old SP/calibration/reward amounts; they are deliberately not real learning time. Retained completion/eligibility alone does not fulfill the history requirement.
- **Fix:** provide an expandable per-phase history view with independently computed real/SP/calibration totals and milestone claim status, plus meaningful source/date information where available. Distinguish untraceable migrated baselines from real source records. The default detail need not become more crowded. Verify a completed phase with all three contribution types, next-phase activation, and reopening/reload.
- **Plan:** D, design §3.2 and §4.5, particularly “旧阶段真实投入、SP、校准和领奖状态归入历史”.

#### I4 — [P2] Retain failed document-link recovery across application recreation

- **Files:** `web/modules/skill-tree-knowledge.mjs:9`, `:16–20`.
- Successful creation awaiting a failed link is remembered only in the adapter's in-memory `pending` Map. The displayed recovery instruction is to retry “新建资料并关联”. Following that instruction in the same adapter reuses the document, but after app reload/recreation the map is empty and the same recovery action creates another document. This is particularly relevant after a native persistence or storage failure that causes the user to reopen the app.
- **Actual in-memory reproduction:** the workspace creates `doc1`, atomic reference linking throws a simulated storage failure, and the public error says “资料已保留，关联未完成。请重试‘新建资料并关联’”. Recreate the adapter with the same retained document store and now-working service; invoke that instructed action again. Result: documents `[doc1, doc2]`, node linked to `doc2`. The original retained document is stranded. This reproduction uses the actual adapter, not a replacement implementation.
- **Evidence boundary:** adapter recreation is executed; a real IndexedDB/native-file application restart was not performed by this reviewer. Loss of the only pending ID across restart follows directly from its closure-local Map, and the fixture isolates that lifecycle boundary.
- **Fix:** make the recovery document identity durably recoverable with the partial operation, or provide an explicit persisted/recoverable “link the already-created document” action after reopening. Do not silently create a fresh file when recovering a known unfinished creation. Preserve the original document and do not delete it as cleanup. Test web/native partial creation, association failure, adapter recreation/reload and retry.
- **Plan:** G, design §5.3 requires retry to reuse the already-created document ID; repository instructions require failure recovery and reopening to be exercised.

#### I5 — [P2] Let the user open a linked knowledge document from the node

- **File:** `web/modules/skill-tree-knowledge.mjs:25`.
- `renderReferences()` renders every valid linked document as a plain `span` plus the remove button. There is no link, click/keyboard action, preview or document-open callback. The node's “选择已有资料” and “新建资料并关联” controls only create associations. A user who deliberately linked study material cannot read that material from its node, and must leave the skill tree and locate it again in the full library.
- **Evidence boundary:** this is a complete current-renderer/caller source trace, not a newly completed browser-navigation test. No dynamic action is attached elsewhere to the plain reference label in the reviewed integration.
- This is distinct from automatic scanning or evidence submission: those should remain explicit. A valid study-material association is reasonably expected to provide navigation to the material; the design also says locked nodes can view their materials.
- **Fix:** use the existing knowledge workspace/document open or preview interface with a semantic accessible control, keeping removal separate. Deleted/unavailable references should retain their clear invalid state and recovery behavior. Verify click and keyboard opening for an existing link, including from a locked node; do not enable opening when the plugin is disabled.
- **Plan:** A/G, design §3.1 and §5.3, plus ordinary expectations for a usable saved document association.

### Minor (Nice to Have)

#### M1 — [P3] Empty goal text is described as an absent phase target

- **File:** `web/modules/skill-tree-ui.mjs:152`.
- `phase.goal || '尚未设置阶段目标'` conflates empty prose with missing numeric target. The final desktop-dark/mobile-large screenshots display that subtitle for “实践能力”, although the fixture creates `targetMinutes:600` and learning/SP remain enabled. Accounting is correct; the text is misleading.
- Use wording such as “尚未填写阶段说明”, or show the numeric target when no prose goal exists. This resolves the Task 6 screenshot question without changing target eligibility.

#### M2 — [P3] Screenshot destinations depend on the test working directory

- **Files:** `web/tests/skill-tree-acceptance-browser.test.mjs:12–30`, `web/tests/skill-tree-graph-layout-browser.test.mjs:11–21`; also the new feature's UI/host screenshot paths at `skill-tree-ui-browser.test.mjs:62` and `skill-tree-host-browser.test.mjs:62`.
- Literal `web/test-results/...` writes to `web/test-results` from repository root but `web/web/test-results` from the documented full-suite `web` cwd. The matrix thus has two plausible artifact sets. Task 6 already records that the root focused matrix and nested full-run matrix have different timestamps. This does not invalidate assertions, but can cause reviewers to inspect an older screenshot while believing it is the completed full run.
- Resolve destinations from `import.meta.url` as the Advisor/knowledge browser tests already do, and identify the authoritative existing evidence path. No cleanup of old artifacts is implied.

#### M3 — [P3] Compressed new UI and browser-test functions obscure integration boundaries

- **Files:** `web/modules/skill-tree-ui.mjs:103`, `:152–157`; `web/modules/skill-tree-styles.mjs`; `web/tests/skill-tree-acceptance-browser.test.mjs:13–30` and the graph layout test.
- A whole detail surface and several independent interactions are single very long lines. This made it unnecessarily difficult to audit stage history, linked-document actions, focus restoration and impacts together. This is the Task 2 deferred maintenance item, also observed by Task 6.
- Format touched code into named rendering/action helpers or readable multiline blocks while preserving behavior. This is lower priority than the functional findings and does not justify a broad style rewrite.

## Validation and readiness evidence

| Evidence | Confirmed result and limit |
|---|---|
| Completed full web run | `node --test --test-concurrency=1 tests/*.test.mjs`, cwd `web`: **1056/1088 pass, 32 fail, exit 1**, duration 3,125,572 ms. Raw tail: `task-6-web-complete.txt`; `task-6-final-exits.json`. Earlier default/concurrency attempts and `task-6-web-serial.txt` were interrupted, not passing baselines. |
| Feature cases inside full run | 96 feature cases passed according to the indexed evidence. They did not cover the integrated counterexamples above. |
| Post-full targeted work | 32 passing targeted records resolve **22 distinct original failures**, not all 32. Remaining ten are two Windows timeout/cleanup limits, two pre-feature style failures and six real pre-feature product behavior failures. |
| Attribution controls | The six include four upload/input-clearing failures, one legacy backup/reminder validation failure and one PNG export failure category as counted in the original index. Actual pre-feature controls support the attribution: appearance listener clearing the same connected input; old importers sharing the unchanged blank-date validator; old/current full hosts both failing modern-color parsing before Canvas/clipboard. These remain unresolved, not GREEN. Importer reconstruction reused the shared current unchanged validator rather than recreating every historical dependency. |
| Mobile | Completed **97/97**, exit 0; `task-6-mobile-complete.txt`. Native bridge/file/background tests include controlled fixtures and Java policy checks, not user-device proof. |
| Helper | Final lifecycle 17/17; separate Windows command/startup/cleanup timeouts remain visible. This reviewer also encountered sandbox CIM denial in the one attempted card-render reproduction. |
| Build/sync | Final source sync, web build, Capacitor sync and offline Gradle exit 0. The first source-sync failure is retained in the build record rather than hidden. Existing classic-script/chunk warnings remain. |
| Current hashes | Independently recalculated runtime `11cff8c1e51d2d1bd896b94eca1fdb7fc9ef79fd4ac3794e42ebd1cb30a92aa0`, knowledge page `8c6415c3cddbf1f45b227e4fff8ece2c6b580335bc4745ffd286fc8aa3aa224b`, APK `a0126220498796e616bedc2e4e2b06c3ead6df472e811f53eee347a6537f45ed`. The recorded manifest also checks matching public/www/Android/APK embedded assets. |

This evidence supports substantial implementation and verified packaging, not complete A–J acceptance. A/D/E/F/G have the specific gaps above; J/Q34 explicitly remains failed in the delivered acceptance record. No physical-device installation, real native background-delivery smoke test or physical touchscreen acceptance was performed. Browser mobile emulation and Java/build evidence must retain those limits.

## Recommendations

1. Repair I1–I5 in one coordinated pass with narrowly targeted regressions: stop between sequential mutations and during durable wait; second-stage and target-impact approval rendering; historical phase drill-down; failed link recovery after recreation; linked document opening.
2. Recheck the touched real UI paths at 390px and enlarged font, including keyboard actions and failure/reopen behavior. Rebuild/sync and verify changed embedded assets after source changes. Do not rerun unchanged suites merely to repeat existing results.
3. Update acceptance A–J/Q rows with the final finding outcomes and preserve the full-suite failure/attribution distinction. Repairing these feature findings does not automatically resolve J/Q34's unrelated existing product failures.
4. Keep source changes uncommitted until separately authorized. This report does not request a new approval gate or authorize merge/publish/cleanup.

## Behaviors considered but declined to judge as feature fixes

- **Existing upload inputs cleared by the global appearance-change handler:** a real unrelated product defect, retained in readiness evidence; the bounded pre-feature control reproduces it. Rewriting the appearance system is outside this feature patch.
- **Existing legacy backup with blank reminder dates rejected by the shared validator:** a real existing recovery defect and still failing; changing unrelated reminder/backup acceptance policy is outside this feature. The historical reconstruction limit is stated above.
- **Existing PNG export failing html2canvas modern CSS color parsing:** real and unresolved in old/current full hosts; a report-export renderer change is outside this feature.
- **The two pre-feature launcher/report style assertions:** retained as real baseline inconsistencies, not weakened or called passing. They do not justify unrelated style repairs in the skill-tree change.
- **Other focus/task/health SP reward pricing:** explicitly excluded by design §4.2; review checked once-only coexistence, not whether their old rates should be redesigned.
- **An extra permanent lock/payment on migrated old challenge nodes:** the recorded Task 1 ruling and design future-eligibility rule deliberately retain old metadata/grants while using the new unified prerequisites. Adding a second unapproved unlock-price system would change the agreed model.
- **Reconstructing precise per-node minutes when editing untraceable legacy sessions:** the Task 3 ruling correctly avoids fabricating allocations or replaying migrated growth. Preserving old associations/metadata is the intended limit.
- **Automatic knowledge scanning or automatic whole-document evidence disclosure:** deliberately excluded; the explicit selection/versioned evidence boundary is appropriate. I5 asks only for user-driven opening of an already-linked document.
- **Physical-device rollout, physical touchscreen/background/filesystem acceptance and production release:** not performed or authorized in this task. No claim of those validations is made; controlled native tests and build evidence have narrower coverage.

No suspected feature issue was silently set aside because the spec did not enumerate its exact trigger. The five Important issues above include normal retry and navigation expectations.

## Assessment

**Ready to merge? No.** The core architecture, accounting and task-level checks are strong, but cancellation can still permit later persisted actions, and the confirmation/history/knowledge surfaces have concrete user-facing gaps. Fix I1–I5 and verify their integrated behavior; separately retain the unresolved full-web regression status rather than presenting attribution or a successful APK build as total acceptance.

## Focused reproduction details

### I1: in-memory foreground and background batch cancellation

Run through Node stdin from repository root. This is the common fixture used in two separate runs:

```js
import {createSkillTreeService} from './web/modules/skill-tree-service.mjs';
import {createAdvisorDefaults} from './web/modules/ai-advisor-domain.mjs';
import {createAdvisorService} from './web/modules/ai-advisor-service.mjs';
let state = {sp: 0, settings: {plugins: {
  'ai-advisor': {status: 'installed', enabled: true},
  'skill-tree': {status: 'installed', enabled: true}
}}, aiAdvisor: createAdvisorDefaults()}, advisor, stopped = false;
const source = {
  getState: () => state,
  commit: async (fn, {guard} = {}) => {
    guard?.(); const draft = structuredClone(state); fn(draft);
    guard?.(); state = draft; return true;
  },
  refresh: () => {
    if (!stopped && state.skillTree.nodes.some(n => n.id === 'first')) {
      stopped = true; advisor.stop(); console.log('STOP_AFTER_FIRST');
    }
  }
};
source.skillTreeService = createSkillTreeService(source);
await source.skillTreeService.initialize();
state.aiAdvisor.config.model = 'fixture';
state.aiAdvisor.config.autonomy.enabled = true;
const toolCalls = ['first', 'second'].map(id => ({id,
  name: 'skill_node_create', arguments: {data: {id, title: id, targetMinutes: 60}}
}));
```

Foreground continuation:

```js
let round = 0;
advisor = createAdvisorService(source, {autoSync: false, transport: {
  chat: async () => round++ ? {text: 'done'} : {toolCalls}
}});
try { await advisor.send('技能搭建', [], {autonomous: true}); }
catch (error) { console.log('send_error', error.name); }
console.log(state.skillTree.nodes.map(n => n.id));
console.log(state.aiAdvisor.proposals.map(p => p.status));
advisor.dispose();
```

Background continuation, starting again from the fresh common fixture:

```js
const row = {id: 'batch', kind: 'interval', snapshot: structuredClone(state), toolCalls};
advisor = createAdvisorService(source, {autoSync: false, transport: {
  pollBackground: async () => [row]
}});
try { await advisor.pollBackground(); }
catch (error) { console.log('poll_error', error.name); }
console.log(state.skillTree.nodes.map(n => n.id));
console.log(state.aiAdvisor.proposals.map(p => p.status));
advisor.dispose();
```

Both actual outputs: stop after first; `AbortError`; node IDs `first, second`; proposal statuses `applied, applied`.

### I4: same document store, recreated adapter

```js
import {createSkillTreeKnowledgeAdapter} from './web/modules/skill-tree-knowledge.mjs';
let docs = [], fail = true, linked = [];
const snap = {enabled: true, revision: 1, data: {nodes: [{id: 'n', references: []}]}};
const service = {
  readSnapshot: () => structuredClone(snap),
  atomicCommand: async cmd => {
    if (fail) throw Error('storage fail');
    linked.push(cmd.reference.documentId);
  }
};
const ws = {
  createSkillDocument: async () => {
    const doc = {id: 'doc' + (docs.length + 1)}; docs.push(doc); return doc;
  },
  ensureSkillDocument: async () => {},
  library: {reference: async id => ({documentId: id})}
};
const make = () => createSkillTreeKnowledgeAdapter({
  source: {}, skillTree: {service}, workspace: async () => ws, isEnabled: () => true
});
try { await make().createAndLink({nodeId: 'n'}); }
catch (error) { console.log(error.message, error.documentId); }
fail = false;
await make().createAndLink({nodeId: 'n'});
console.log({docs, linked});
```

Actual output: first recovery error identifies `doc1`; after recreation `docs` contains `doc1` and `doc2`, while `linked` contains only `doc2`.
