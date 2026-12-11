# Task 5 Fix1 limited re-review

## Spec compliance: PASS for I1 / I2 / I3

Scope: the appended Fix1 report, the original three findings in `task-5-review.md`, and the exact incremental `task-5-fix1-review-package.diff`. Reviewed the changed source and regression tests; generated runtime was represented by its hash. No code changes, suite reruns, additional agents, commits or publication. This is a scoped correction verdict, not final A–J acceptance.

| Original finding | Verdict | Evidence and reasoning |
| --- | --- | --- |
| I1: cancellation during evidence preparation still sends | **ADDRESSED** | `captureSendGuard()` captures the existing service generation and conversation before any evidence await. Both the runtime sender and direct `submitEvidence` assert it before calling send. Stop/dispose/config changes invalidate that generation; conversation switching is checked explicitly. Deferred actual-service tests cover all four and assert zero messages/transport calls. The actual composer close scenario also reaches its unchanged call/message-count assertions. |
| I2: frozen quotes bypass knowledge authorization | **ADDRESSED** | Frozen files retain `sourcePluginId:'knowledge-base'` and document identity; service file normalization preserves those fields and checks knowledge availability. `assertReferenceAccess` is passed into the shared commit queue's optional authorization guard, and is repeated before/after relevant request awaits, model/tool execution, the seventh summary request and title generation. Thus an originally valid selection cannot be persisted/sent after revocation at the reviewed boundaries. Whole-document reads recheck availability after get/read; old quotes retain their exact text/revision without a fresh library read. Regression tests cover disabled quote-only input, resolver revocation, the actual durable wait and late summary/title boundaries. |
| I3: native post-create failure loses document ID | **ADDRESSED** | The native creation catch attaches the already-created stable ID when persistence or refresh fails. `newNote` attaches it on post-creation render failure. `createSkillDocument` catches the whole creation/placement/durability sequence and records the chosen folder for retry; `ensureSkillDocument` retries placement/persistence on that ID before linking. Native mocks exercise actual native creation with persistence/refresh/render failures and assert one physical-save request and the same linked ID. Browser placement failure exercises the actual workspace and verifies one document and the original ID after retry. |

## Quality verdict: Approved for this limited correction scope

No new blocking regression identified in the Fix1 diff. The optional commit authorization defaults to a no-op for other callers, while request commits add the specific reference check. Failure-status bookkeeping intentionally remains on ordinary commit so it can record cancellation/failure after authorization is revoked. The existing generation guard and controller ownership are retained. The changes do not alter domain growth, prerequisite grants, reward settlement or phase activation authority.

## Strengths

- Cancellation uses the existing service lifetime rather than a separate competing cancellation state.
- Knowledge provenance survives generic-file normalization and initial message persistence; immutable evidence contents are preserved.
- Retry recovery reuses the created document and the selected existing folder, without compensating deletion or a second creation.
- New tests exercise the real service/native coordinator at deferred boundaries, not just presence of source strings.

## Critical / Important / Minor

- Critical: none newly identified.
- Important: none newly identified; I1–I3 closed within this scope.
- Minor: none recorded.

## Cannot verify / out-of-scope handoff

- Retained `task-5-fix1-tests.txt` confirms **73 tests, 73 pass, 0 fail**, 5089.5088 ms. I inspected that summary and the added test cases; did not rerun the suite.
- Retained browser log confirms the cancellation counts and final completion diagnostic for all product assertions. Its command still **failed**: `hookFailed: Isolated Chrome process tree did not exit`, TAP 0 pass / 1 fail, 42037.3865 ms. This is not a GREEN browser run. Helper lifecycle resolution remains Task 6; no helper changes were authorized or performed here.
- Browser execution preceded the two final summary/title authorization guards. Those guards are covered by the final 73-test run; no layout change was introduced by Fix1.
- Web build and guarded mobile source synchronization are reported successful. No independent mobile build, full mobile-suite rerun, packaged APK, native device installation or physical filesystem test was performed for this re-review. The previous mobile **96/97** result and its return-action failure remain Task 6 work.
- Full A–J integration, 1 SP = 18 minutes / 30% cap, once-only milestone rewards, strict prerequisites and retained grants, confirmed locked-node calibration, separate actual/SP/calibration accounting, user-only next-phase activation, complete theme/font/keyboard matrix and release acceptance remain the final cross-task review. No untouched-code observation is promoted to a new Fix1 blocker.

Recommendation: accept the I1–I3 corrections and proceed to Task 6 with the browser cleanup and earlier mobile regression explicitly open.
