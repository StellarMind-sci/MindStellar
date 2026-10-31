# Task 5 independent review

## Spec compliance: FAIL pending fixes

Reviewed the Task 5 brief, final report and task-scoped snapshot diff against the captured preTask5 baseline (not Git main). Generated bundle content was excluded as specified. No implementation files changed and no reported suites rerun.

The normal paths satisfy the task: optional/default-empty association, stable document IDs, retained invalid references, unlink without deletion, durable browser creation, same-adapter retry after linking failure, explicit immutable evidence, shared web/native import validation, legacy compatibility and full authority/wallet preservation. The actual composer bridge is present. However, its newly introduced pre-send asynchronous work escapes cancellation and knowledge availability checks. Native partial creation failures also escape the advertised retry-ID contract.

## Cannot verify / remaining acceptance

- Full design A–J, global economy/prerequisite/phase invariants and holistic theme/font/keyboard acceptance are cross-task requirements assigned to Task 6, not independently certified here. Task 5 does not change domain growth calculations or grant autonomous next-phase activation.
- The report records mobile regression **96/97**, with `ai-web-sync.test.mjs:90` failing its return-function assertion. This review does not turn that into GREEN or establish its baseline provenance experimentally. Task 6 must resolve it.
- Native filesystem creation and packaged/device execution were not freshly tested in Task 5. The actual browser fixture uses isolated IndexedDB/mock transport. The native failure finding below is a traced code path, not a device repro.
- Reported desktop/390px rendering and builds are accepted as reported evidence; I additionally inspected the retained 390px screenshot and found the new dialog readable and contained. Large font, alternate themes and keyboard sequences were not exercised by this review.

## Strengths

- Current node revision and plugin status are checked around picker awaits and at the atomic link boundary; retries retain successful document creation instead of deleting user content.
- Evidence clones the original skill revision and selected quote snapshot; whole-document resolution verifies revision across pages and never scans unselected documents.
- Restore validation is placed before replacement, and focused tests compare nonempty authoritative collections and the global wallet through the actual codec.
- The report distinguishes focused passing checks, full-suite failure, generated assets and native-device limits accurately.

## Critical

None identified.

## Important

### I1 — Cancellation does not cancel evidence preparation; a cancelled request can subsequently be sent

**Location:** `web/modules/skill-tree-advisor.mjs:88–91` (new sender), integrated at `web/modules/ai-advisor-runtime.mjs:29–30`.

The wrapper awaits `freezeSkillEvidenceReferences` before entering `service.send`, without reserving a service cancellation generation or sharing an abort signal. During that await, the existing UI's Stop/close path calls `service.stop()`, which advances the generation but has no active send controller to abort. Once resolution completes, line 91 starts a fresh send using the new generation. The UI has already announced cancellation, but the request and selected document still reach transport and are persisted. A slow PDF extraction or iframe startup makes this a practical interaction, not a theoretical synchronous race.

**Focused repro:** used the real `createAdvisorService`, real skill service/defaults, a deferred evidence resolver and in-memory transport. Start wrapped send, call `service.stop()`, resolve evidence, await send. Output: `transportCallsAfterStop=1`. No network or user data involved. Existing UI `cancel()`/`stopApi()` and service `stop()` were consulted specifically to validate this integration risk.

**Required fix:** include evidence preparation in the same cancellable operation lifecycle as service sending. Stop/close/dispose and other actions that invalidate the send must prevent the later `service.send` call. Add a focused deferred-resolver cancellation regression.

### I2 — Freezing a knowledge quote into a generic file bypasses current knowledge availability checks

**Location:** `web/modules/skill-tree-advisor.mjs:80–83`, `:90–91`; the resolver's asynchronous boundary is also `web/modules/skill-tree-knowledge.mjs:24`.

An existing quote snapshot is cloned directly without invoking `knowledge.resolveEvidence` or any knowledge availability check. It is then retyped as `kind:'file'`. The existing service checks knowledge availability only for knowledge-document/knowledge-quote kinds, so it accepts the generic file even when knowledge-base has been disabled since attachment selection. Whole-document resolution similarly has no post-read availability check, so disabling knowledge while its read awaits can lose the same protection. Preserving old snapshot content is correct; discarding the source permission check is not.

**Focused repro:** after the cancellation repro, disable `settings.plugins['knowledge-base'].enabled`, keep skill-tree/Advisor enabled, then send a skill reference plus an attached quote snapshot through the new wrapper. The actual service and mock transport accepted it; cumulative output: `transportCallsWithKnowledgeDisabled=2`. The existing service's knowledge-reference check would reject this attachment before conversion. No library lookup or external request was needed.

**Required fix:** retain knowledge provenance/authorization through freezing and recheck current source availability at the send boundary, including quote-only input and revocation during a document read. Keep immutable quote content unchanged. Add regressions for both cases.

### I3 — A native file created before persistence/refresh fails loses its retry identity

**Location:** `web/modules/knowledge-workspace.mjs:185`.

The `error.documentId` catch begins only after `await newNote(...)` and `fileTree.placeFile(...)`. The unchanged native creation path (`knowledge-native-workspace.mjs:87`, consulted for this specific durability risk) first saves the physical file, allocates/pushes its document ID, then awaits `persist(d)` and `refresh(...)` before returning. If either latter await fails, `newNote` rejects before Task 5's catch can attach that ID. The adapter only retains failures carrying `documentId`, so the user is sent back through a fresh creation dialog instead of retrying the already-created document. The duplicate-name guard can then reject the same name, leaving the requested create-and-link operation stranded despite a real file existing.

**Required fix:** propagate the created stable ID from every post-creation failure boundary, including native persistence/refresh (and post-creation render/placement), then resume durability/linking for that ID. Use a mocked native-path partial-failure test; a real filesystem/device test is not necessary to verify this contract.

## Minor

None recorded. No formatting-only blockers.

## Quality verdict: Needs fixes

Fix I1–I3 and run focused regressions plus the relevant existing Task 5 checks. Whole-app/global acceptance remains Task 6. These findings concern actual cancellation, permissions and recovery behavior, not visual polish.
