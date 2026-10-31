# Task 4 scoped re-review 1

Spec compliance: **PASS for Task4 reviewed scope**. Task quality: **Approved**.

Reviewed only task-4-fix1-review-package.diff against task-4-fix1-base (three actual source/test files and one generated-bundle hash), the Fix1 report addendum, and the named evidence footers. Did not reopen the unchanged implementation for a broad audit. No tests were rerun, no further experiments were needed, and no source/Git changes were made. This file is the only reviewer write.

## Original findings

### R1 — ADDRESSED

`web/modules/ai-advisor-service.mjs:145` captures a cloned skill baseline synchronously with the outgoing context, before any awaited model work. `assessmentBinding` at line 130 binds calibration/phase-target responses to the baseline node, active phase and revision and enforces selected-reference scope. `checkAssessment` at line 136 rejects later revision/phase changes; its calls cover response processing, pending insertion, editing and the existing atomic settlement authorization guard. Proposal edits preserve assessment metadata and cannot retarget or refresh a stale assessment.

The new R1 tests exercise actual controlled transport callbacks that change learning or target minutes while the request is in progress. They assert no stale calibration proposal/persistence and preserve legitimately earned concurrent SP. The second test covers selected-node mismatch, phase/node retarget edits, preserved metadata, stale edit rejection and stale approval rejection. These cover the original reproduction and the relevant edit escape path.

The revision policy remains deliberately conservative: unrelated skill revision changes also require a new assessment. This is explicitly documented and is a defensible safety tradeoff, not a hidden partial fix.

### R2 — ADDRESSED

`web/modules/ai-advisor-service.mjs:188` records foreground task origin; line 350 records background task/result origin. Editing preserves this trusted metadata outside model arguments. Settlement derives jobId from it at line 217 and rechecks the current task through the atomic authorization callback.

At line 225 missing, cancelled and paused jobs are rejected. The explicit completed-once exception requires user confirmation (not autonomous application), a once schedule, completed status and lastRunAt. Consequently ordinary once-job completion does not invalidate a legitimate pending proposal, while cancellation/pause and autonomous work after completion remain blocked.

The R2 tests cover calibration and accumulated-target proposals; cancellation and pause after receipt; origin survival through editing/normalization; cancellation at the durable guard with no state publication; and normal once completion followed by exactly one successful approval. This directly closes the original after-receipt cancellation defect.

### R3 — ADDRESSED

`web/modules/skill-tree-advisor.mjs:25` now routes each direct read through skillReadContext's explicit projection, then applies the optional ID filter. It no longer serializes stored entity objects. The same projection excludes legacy/reference/source payloads while retaining the authorized structural category and safe phase information.

The R3 test covers all four categories, matching/missing IDs, private markers and preservation of activePhaseId, computed progress and target minutes. It protects both the privacy boundary and useful read behavior.

## New findings introduced by Fix1

- Critical: none found.
- Important: none found.
- Other actionable findings within this scoped re-review: none found.

## Evidence and remaining scope

Inspected task-4-fix1-tests.txt: 118 tests, 118 passed, 0 failed, 4130.5796ms. Test source demonstrates behavioral regression coverage rather than source-string assertions. The report records the separate R1/R2/R3 behavioral RED and GREEN runs; those were not repeated by the reviewer.

Inspected the final cached Android build footer: BUILD SUCCESSFUL in 9s, 217 actionable tasks (27 executed, 190 up-to-date). The report records successful current-resource cap:sync and identical web/mobile/Android runtime SHA256 212630F1D9FEDA6C7EC9BDE8182919585F7C7DC7F796714F285035217902D846; the review package's generated web hash agrees. Binary bundle contents and APK execution were not independently inspected, and no device installation is claimed.

Out-of-scope findings: none newly raised. The existing Task5 KB picker/resolver and backup work, Task6 complete regression and full desktop/390px/theme/large-font/keyboard matrix remain separate acceptance work. Earlier browser/Java results were not rerun for Fix1; this approval concerns the reviewed Task4 source changes and closes R1–R3, not the entire A–J delivery.
