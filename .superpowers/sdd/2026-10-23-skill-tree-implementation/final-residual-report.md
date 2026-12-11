# I4 residual — repeated unsaved-document recovery

Status: **Implemented and focused validation passed; original full-regression limitations retained.** Root explicitly allowed this one narrow correction after final-re-review.md. I1/I2/I3/I5/M1–M3 were not reopened. No new reviewer, subagent, commit/push/merge/install/cleanup or broad suite.

## Root cause and correction

Read final-re-review.md including its executed two-attempt reproduction before editing. The create failure correctly produced `recoveryRequiresCurrentPage:true`, but adapter pending stored only the document ID. A later failed ensure therefore used the durable-retention message despite no successful save.

`web/modules/skill-tree-knowledge.mjs` now retains this boolean with the pending ID. Every ensure failure leaves the flag set and continues to say “资料尚未保存，请保持此页面打开…”. The flag is cleared only after the existing `ensureSkillDocument` method actually resolves successfully. If the later reference/link operation fails, the document is now durable and the existing-material recovery instruction is appropriate. An absent ensure method cannot clear an unsaved flag. No schema/store/workspace/native change was introduced.

The browser's persistent quota failure still cannot guarantee survival after closing an unsaved page. This patch keeps that limitation truthful across repeated retries instead of implying durability. Document creation remains once, and retries keep its identity.

## Strict scope

Frozen baseline: `final-fix-review-base/manifest.json` (18 files), untouched. Existing source/test changes are limited to:

- web/modules/skill-tree-knowledge.mjs
- web/tests/skill-tree-final-fix.test.mjs
- web/tests/skill-tree-final-fix-placement-browser.test.mjs
- necessary generated web/scripts/learning-workspace-runtime.js and mobile output copies
- appended acceptance documentation

Original repair/review reports and snapshots remain intact. `final-residual-changes.json` records before/after hashes relative to the frozen baseline. No new product/test file; new artifacts are only residual reports, wrapper, verification script/manifests/logs.

## RED → GREEN

1. Added two unit scenarios with real exported adapter: first create throws unsaved/current-page error; next **two** ensure calls continue failing. Both require the keep-page warning and reject retained/existing-picker claims. They then restore storage and either link successfully immediately or first fail the link after successful ensure; the latter must now show existing-material recovery. Both finish with one creation and the same document ID.
2. Extended only the existing browser quota case. It injects actual iframe IndexedDB `documents` put failures, counts actual workspace creation, retries twice while failure persists, restores put, injects one association failure after the document becomes readable from the library, then retries successfully with the same ID and exactly one document. No real user storage/profile was used.

| Exact command | Log | Result |
|---|---|---|
| `node --test --test-name-pattern='unsaved recovery' web/tests/skill-tree-final-fix.test.mjs` before source correction | final-residual-red-unit.txt | 0/2 pass,2fail,exit1; both fail on premature retained message |
| `node --test --test-name-pattern='web storage failure' web/tests/skill-tree-final-fix-placement-browser.test.mjs` before source correction | final-residual-red-browser.txt | 0/1,exit1; real repeated quota retry shows wrong message |
| `node --test web/tests/skill-tree-final-fix.test.mjs web/tests/skill-tree-knowledge.test.mjs` after correction | final-residual-green-unit.txt | **16/16,exit0** |
| Same browser name-filter after correction | final-residual-green-browser.txt | **1/1,exit0**; creation count1, two repeated failed ensures, later link-failure wording, eventual same-ID link |

Browser calls used the existing isolated Chrome helper with owned-process CIM escalation. No full suites, other browser scenarios, packaging-startup tests or visual screenshots were repeated. UI layout did not change.

## One final source build and packaging chain

All commands ran from repository root, with current cached dependencies only:

- `npm --prefix web run build` — exit0; final-residual-web-build.txt.
- `final-residual-source-sync.ps1` — exit0; final-residual-source-sync.txt. **All431 prior destinations** checked against `final-fix-mobile-generated.json` before any copy. A mismatch would throw. After formal unchanged sync, all306 resource mappings compared against **current source bytes** rather than stale historical source hashes. Wrote new `final-residual-mobile-generated.json`; original manifest remains unchanged. Correct immediate `$?`/Stop handling; no LASTEXITCODE workaround.
- `npm --prefix mobile run cap:sync` — exit0; final-residual-cap-sync.txt. Existing classic-script/chunk warnings retained.
- Cached offline Gradle — exit0, **BUILD SUCCESSFUL7s,217tasks27executed190up-to-date**; final-residual-android-build.txt. No fallback/download attempt in this correction.

```powershell
$env:JAVA_HOME=(Get-ChildItem -Directory mobile/.toolchain/jdk21|Select-Object -First 1).FullName
$env:ANDROID_HOME=(Resolve-Path mobile/.toolchain/android-sdk).Path
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
& ./mobile/android/gradlew.bat -p mobile/android --offline assembleDebug
```

`final-residual-verify-hashes.py` exit0; `final-residual-artifact-hashes.json` and final-residual-hash-verification.txt verify actual current source/public/www/Android/APK ZIP entry bytes:

- Runtime SHA256 **d70f80c14a7b8bb1543899a57f64ab723846ba8716c9a84643530c5f857c7ff3** across allfive layers.
- Adapter SHA256 **44849b0605c9a3eeef525a7d38f1a91d38c78087f8a1a4d864f20db8038cf3fb** across source/public/www/Android/APK, also matching mobile/src.
- All431 generated destinations match new manifest; all306 packaged modules/assets match source and all package layers. Resource set unchanged.
- APK **42,924,767bytes**, SHA256 **eb3edcf6371934071881f8519d120a72b5e6c2a0e34863ec052cb30f1d8b32e9**.
- Native codec unchanged **d0f4ea2d61ee4a87731003e84b29f4060faab65eb8e474a74e117109f4cff313**.

No source changes after this build. Final exits: final-residual-exits.json.

## Acceptance and limits

The sole I4 residual is corrected and covered by its exact failure sequence and truthful transition to durable recovery. Root owns final acknowledgment; no additional broad review was started. Existing review closure for I1/I2/I3/I5/M1–M3 is preserved.

Historical fullweb remains1056/1088 with32fail/exit1; prior targeted evidence resolves22 of those, leaving ten known failures. J/Q34 remains failed full-regression acceptance. Earlier mobile97/97/skill96 and earlier feature validation are historical, not rerun here. No physical-device filesystem/background/touch acceptance, external model/provider, real-user data, install, commit/push/merge or cleanup. The previously documented standalone Advisor deferred Office dependency boundary is unchanged.
