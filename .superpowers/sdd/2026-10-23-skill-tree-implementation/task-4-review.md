# Task 4 independent review

Spec compliance: **FAIL**. Task quality: **Needs fixes**.

Scope: original task-4-review-package.diff (17 source/test entries; generated bundle omitted), plus task-4-supplemental-permissions.diff. Reviewed against task-4-brief.md and design sections 4.4, 6, 7. Source review only except three narrowly targeted, in-memory Node experiments for unanswered risks. No source edits, existing test reruns, Git mutations, or cleanup. Only this report was written.

## Findings

### R1 — P1: Bind calibration to the state actually supplied to the model

Location: `web/modules/ai-advisor-service.mjs:174` (proposal generation), with evidence attachment at line 177.

The submitted skill reference is validated before the model request, but when the response arrives, `proposeAdvisorTool(enrich(source.getState()), ...)` builds a new proposal baseline from the latest state. The submitted reference revision is retained as evidence but never compared against that baseline. Learning or target changes while the model is responding are therefore silently adopted into an assessment produced from older context. The later settlement revision check cannot catch this because it compares against the refreshed baseline.

Focused reproduction: submit reference revision 1 for a 60-minute node; inside the controlled chat response, record 50 minutes of new learning before returning a 20% calibration. The proposal has revision 2 and approval succeeds, recording -38 calibration minutes and reducing effective growth to 20%. Exact output: `{"submittedRevision":1,"proposalRevision":2,"actualMinutes":50,"calibrationMinutes":-38,"approved":"approved"}`. Actual time is preserved, but the stale assessment overrides the later growth, contrary to section 4.4's expired-advice rule.

Capture and validate the assessment node/phase/revision used by the model, including the selected reference, rather than refreshing it implicitly when constructing a proposal. On mismatch require a new assessment. Add a controlled-transport case where learning occurs during the model wait; existing tests change learning only after the proposal exists and miss this window.

### R2 — P1: Preserve task origin through pending proposal approval

Location: `web/modules/ai-advisor-service.mjs:337` (background pending proposal), `web/modules/ai-advisor-service.mjs:225` (approval dispatch); the conditional task check is at line 212.

Background proposals requiring confirmation retain only conversationId, not row.jobId. Later `decide(..., 'approve')` invokes `settleSkill(proposal)` with its default jobId=null, so the current task-status guard is skipped. A task cancelled or paused after receipt can still change growth and award SP through its pending proposal. This violates the brief's application-time task cancellation recheck and section 6.2.

Focused reproduction: daily job emits an accumulated-target change from 60 to 10 minutes after 10 minutes of learning; poll leaves it pending; cancel the job; approve the proposal. Exact result: `{"pendingProposalJobId":null,"jobStatus":"cancelled","proposalStatus":"approved","target":10,"sp":20}`.

Persist trusted origin metadata with pending proposals and recheck cancelled/paused origin at durable approval. Distinguish a once-job's normal completion from cancellation so legitimate pending confirmation is not accidentally blocked. Cover cancellation after receipt, not only jobs already cancelled before polling.

### R3 — P2: Apply the safe projection to direct read-tool results

Location: `web/modules/skill-tree-advisor.mjs:25`.

`skill_*_read` clones complete stored entities and phases directly, whereas summary/context and proposal previews use the explicit static-field projection. Migrated nodes carry `legacy`, and nodes can carry selected reference snapshots. Calling `skill_node_read` consequently exposes fields that the reported privacy boundary excludes, independently of optional knowledge resolution. The response flows directly into model tool messages.

Focused reproduction placed a marker in a node's valid legacy object and called the normal authorized read tool. Result: `{"readReturnedLegacy":{"privateMarker":"LEGACY_PRIVATE"}}`. The domain migration itself preserves original legacy objects, so this is a reachable stored shape, not an arbitrary unsupported top-level field.

Use the same explicit safe entity/phase projection for direct reads, with optional ID filtering, and test migrated nodes and references. Reading a structural node should not implicitly disclose preserved migration payloads or evidence snapshots.

## Required-category assessment

- Four structural categories: all CRUD and restore tools are registered, independent capabilities are checked, recursive schemas are closed, and deletion uses recoverable archive with original IDs. No next-phase or arbitrary growth-field tool is exposed. Direct read projection needs R3.
- Single queue/atomic settlement: actual writes use skill service atomicCommand; command capture, current revision/plugin/permission guard, synchronous status settlement and persistence-failure behavior are coherent. No alternate writable skillProgress authority remains in this path. Current task authorization is incomplete under R2.
- Foreground/autonomous/background: normal foreground preview is retained; authorized structures apply; accumulated targets/calibrations remain pending; deterministic proposal IDs and receipt markers support deduplication, including settled-before-ack retry. R2 leaves a cancellation gap after pending receipt.
- Accumulated target confirmation: presence of allocations, SP contributions or calibration forces user confirmation; pure preview computes progress and wallet changes without persisting. This does not compensate for missing task origin.
- Immutable evidence: submitted text/attachments are copied, edits retain evidence, explicitly selected document resolution captures a revision, and existing quote snapshots are not refreshed. R1 leaves the model-time state binding incomplete.
- Two settings surfaces: both edit the same config.permissions/config.capabilities/config.autonomy. Skill settings disable unavailable autonomous controls and group capabilities. Browser test exercises changes in both directions.
- Native parity: policy includes the 22 new tools and plugin/global/autonomous intersections; Worker and Protocol describe pending host application and mandatory calibration confirmation. Tests invoke Java rather than only asserting source strings.
- Supplemental permissions patch: inspected; model-facing archive route/successor titles now respect their read capabilities while the user's local impact card retains them. This resolves the reported supplemental defect; it does not resolve R3.

## Evidence and limits

The final task-4-tests.txt footer inspected during review records 113 tests, 113 passed, 0 failed, 3859.6479ms. The reported browser run is 1/1 and real Java subset 2/2; their test code was inspected, not rerun. The three experiments above execute only a synthetic state and mocked transport, without real model calls, credentials, filesystem persistence, native storage or personal data.

No independent screenshot inspection or full desktop/390px/theme/large-font/keyboard matrix was performed in this source review. Existing browser code does capture desktop and 390px, but does not establish the full matrix; Task6 remains responsible. Task5's optional KB picker/resolver and backup integration were not accepted here. At the time of review, the mobile build addendum still says final cap:sync/Gradle evidence will follow; final packaged-asset hashes/APK build are therefore not independently verified by this report. Generated bundle bytes were intentionally outside source review.

The architecture and focused tests form a useful base, but R1–R3 need correction and focused regression evidence before Task4 approval.
