# Final fix wave — I1–I5 / M1–M3

Status: **DONE_WITH_CONCERNS; awaiting root scoped re-review.** All five feature findings are implemented and covered by focused behavior checks. Full web acceptance remains failed for the previously recorded ten unresolved failures; no merge/release/device approval is implied.

## Scope and authority

Read final-review.md first, then final-review-brief.md, canonical design and plan. Q37/root task authorized this coordinated repair. Preserved the frozen 68-file final-review-base, preexisting dirty user code, original review and old evidence. No commit/push/merge/install/cleanup, no real-user profile/provider/storage, no helper reviewer or subagent. Used systematic root-cause reproductions and RED before defect repair. Root separately approved and snapshotted `mobile/scripts/sync-web-source.ps1` in `final-fix-extra-base/manifest.json` before its packaging edit. No other existing file outside the original 68 was edited.

## Finding closure

| Finding | Final behavior | Evidence |
|---|---|---|
| I1 P1 | send passes original assertRequest into settleSkill; poll passes original generation guard; every skill operation checks cancellation before starting; atomic durable guard retains it. AbortError is propagated instead of converted to a tool rejection. Independent user approve still captures its own current generation. | Foreground/background stop-after-first RED persisted second; both now keep only first. Foreground/background stop during second durable wait also covered. Existing approval/concurrent/revocation regressions pass. |
| I2 | `skill-tree-projections.mjs` shares read-only phase summary/impact between manual target dialog and Advisor card. Cards resolve bound phase ID or the before node's activePhaseId, show before/after progress, actual/SP/calibration, newly settled reward delta, remaining SP-equivalent capacity, newly eligible successors, retained grants. | Actual second-stage target and calibration cards show 当前第二阶段/120 rather than first600. Target600→60 fixture changes10→100%, rewards20SP, remaining18minutes, unlocks后继; applied result equals preview. Actual styled Advisor host captured at390/150%. |
| I3 | Each history phase expands to separate real/SP/calibration totals, learning-record or manual-record source label, local date/time, and50/100% claim states. Historical phase computed independently of current. Migrated rows say migration baseline/original source/date unknown; migration claims explicitly say no new payout. | Completed first phase real240/SP180/calibration180, both claims, then next phase120; real UI history/reload assertions. Source opaque IDs removed; dates formatted local YYYY/MM/DD HH:mm. |
| I4 | No schema/independent journal. Recovery explicitly says choose existing retained material, not create a new one. Existing selection ensures the selected document then links it. Browser ensureStored precedes placement; create/render/placement catch attempts to persist recoverable document. Same-instance pending retry still reuses ID. | Web atomic link failure→actual reload→picker→same document and count1; placement failure RED lost doc after reload→GREEN retained sameID. Sustained IndexedDB put failure truthfully instructs keep page open; after restoring storage same-instance retry uses sameID/count1. Native persist/refresh/render failures recreated from actual persisted catalog/physical-file inventory, file/save count stays1. |
| I5 | Valid reference is a semantic button with accessible open name/title; invokes existing workspace.select then existing host switchPage('knowledge-base'). Removal is a separate SVG action; invalid row disabled; plugin disabled removes open controls and guards asynchronous action. No evidence read/disclosure is added. | Actual click and Enter open saved document from locked node, selected documentID and active knowledge page verified. Disabled plugin has disabled association/no open button. |
| M1 | Empty prose reads 尚未填写阶段说明; numeric target semantics unchanged. | Actual detail after reload, normal growth regressions. |
| M2 | Four named acceptance/layout/ui/host tests now resolve screenshot/result destinations from import.meta.url. Old artifacts remain. | Syntax checks all exit0; module-relative paths independent of root/web cwd. Existing root focused and nested full-run screenshots remain distinct historical evidence. |
| M3 | Extracted phase-history rendering and shared impact projection; reference rendering/actions now named multiline functions; touched detail groups and four touched browser tests separated into readable statements. | No broad stylesheet rewrite. Whitespace/comment-only final formatting syntax-checked; final screenshots inspect actual touched surfaces. |

### Recovery boundaries

- Web already-durable document identity survives reload; failed placement no longer precedes the first durable document write.
- If browser document storage itself keeps failing, there is no durable document to recover after closing the page. UI says keep the current page open and retry after restoring storage; it does not claim cross-reload durability or silently create another document. The recovery fixture restores storage and verifies same document.
- Native first catalog-persist failure occurs after a physical file exists. On recreation the existing configured-directory refresh finds that **same physical file**, may create a new catalog UUID because the old random ID was never persisted, and the user selects it. No second file/save. If catalog persist succeeded and later refresh/render failed, original UUID survives. This uses existing native refresh, not a new scan or authority.
- No source file is deleted or recreated as cleanup.

## RED → GREEN and all attempt outcomes

Commands run from repository root unless stated. Browser commands used owned temporary Chrome profiles; Windows CIM escalation was required. Tests blocked external HTTPS and used controlled models/stores.

| Log | Command/result and interpretation |
|---|---|
| final-fix-red-unit.txt | `node --test web/tests/skill-tree-final-fix.test.mjs`:2/6 pass,4fail,exit1. Both batch stop-after-first defects reproduced; both recovery-instruction assertions failed. Durable-second-wait2 already passed. |
| final-fix-green-unit.txt | Same initial6 tests:6/6 exit0 after service/adapter fixes. |
| final-fix-red-browser.txt | First sandbox browser attempt:0/1,exit1 before product assertion; owned-process CIM denied. |
| final-fix-red-browser-owned.txt | Escalated actual renderer: wrong old-phase card, absent impact fields, missing history totals all RED. Later reload blocked by actual unsaved-note beforeunload;180s timeout;3fail/1cancelled,exit1. |
| final-fix-browser-attempt2.txt | Three repaired card/history assertions GREEN, then same beforeunload fixture timeout,exit1. |
| final-fix-browser-attempt3.txt | Added bounded CDP diagnostic;3 assertions GREEN but Page.reload itself remained blocked by beforeunload,timeout/exit1. |
| final-fix-browser-attempt4.txt | Explicitly accepted isolated unsaved-note dialog; recovery succeeded; keyboard open assertion failed (CDP Enter omitted carriage-return text),exit1. |
| final-fix-browser-open-diagnostic.txt | Actual selected doc correct but page-tree remained active; confirmed missing native Enter activation in fixture,exit1. Added text carriage return to key event; click is independently checked in final test. |
| final-fix-browser-attempt5.txt | Main3 subtests+parent and placement reload case:5/5 exit0. |
| final-fix-native.txt | New recreation fixture3fail because fake reference omitted required reference ID; product was not blamed. |
| final-fix-native-green.txt | Correct valid reference fixture:3/3 exit0; actual native coordinator/file inventory recreation. |
| final-fix-placement-red.txt | Actual web placement failure→reload picker lost document:0/1 exit1. |
| final-fix-focused-unit.txt | Intermediate applicable domain/service/advisor/KB/new tests77/77 exit0. |
| final-fix-focused-final.txt | Final domain/service/advisor/KB/new tests78/78 exit0 after all behavior repairs; later changes only readable history, packaging and tests. |
| final-fix-unit-final.txt | Expanded targeted unit7/7 exit0, includes actual target reduction/reward/unlock preview. Overlaps78; not an additional unique total. |
| final-fix-browser-regression.txt | New recovery/card/history tests plus existing Advisor/knowledge browser suites8/8 exit0. |
| final-fix-visual.txt | Focused expanded history/impact capture4/4 exit0; early impact capture outside styled host explicitly superseded below. |
| final-fix-packaging-red.txt | Before packaging repair:0/2 exit1; direct missing CSS and actual knowledgeWorkspace boot timeout. |
| final-fix-browser-final.txt | Final readable history/styled host/recovery/actual packaged boot7/8,exit1. Static regex recursively followed deferred Node parser import and rejected jszip; actual packaged page, save/reload/open passed. |
| final-fix-packaging-green.txt | Startup-only dependency check and actual bundled Office document extraction2/2 exit0; subsequently strengthened to retain local dynamic dependency existence checks. |
| final-fix-packaging-final.txt | Strengthening fixture2fail/exit1: incorrectly treated a direct dynamic docx import as startup, plus reload wait observed old context before navigation and then lost it. Both fixture issues corrected, no product edit. |
| final-fix-packaging-verified.txt | Final HTML/CSS/static+relative dynamic closure, explicit deferred bare classification, actual offline boot/save/reload/open and bundled DOCX extraction:2/2 exit0. |
| final-fix-final-screens.txt | Final actual styled Advisor and history lower scroll captures:4/4 exit0. |

Final pure command: `node --test web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs web/tests/skill-tree-advisor.test.mjs web/tests/skill-tree-knowledge.test.mjs web/tests/skill-tree-knowledge-native.test.mjs web/tests/skill-tree-final-fix.test.mjs web/tests/skill-tree-final-fix-native.test.mjs`.

Final browser coverage is the successful individual cases above; do not relabel the preserved7/8 intermediate log as all-green. No unchanged full web/mobile suite was rerun. Final four path-test formatting initially split three semicolon comments into code; `node --check` caught this, comments restored, all four checks exit0. No behavior changed by this formatting.

### Visual evidence

Authoritative current images under `web/test-results/`:
- skill-tree-final-fix-history-readable.png and history-rewards.png:390px/150% enlarged font, old phase expanded, local date/source labels and claims.
- skill-tree-final-fix-approval-styled.png and approval-consequences.png: actual existing Advisor panel and card stylesheet, second-phase before/after and lower reward/capacity/eligibility section. Proposal data/rendering uses source modules and controlled fixture rather than remote model.
- skill-tree-final-fix-open.png: real knowledge workspace opened from saved association.
- skill-tree-final-fix-packaged-knowledge.png: offline served mobile/www page after save/reload/open.

Early history.png captured top only; history-expanded.png showed raw dates; approval-impact.png lacked mounted Advisor host CSS. All retained as superseded evidence, not final layout acceptance. Root separately inspected final readable/styled/consequences screenshots. Browser viewport emulation is not device touchscreen acceptance.

## Packaging correction and guarded builds

Final hash audit discovered that prior APK knowledge HTML referenced `modules/knowledge-workspace.mjs` and knowledge CSS while mobile/www contained neither. Matching HTML hashes alone had missed this. Root approved the bounded formal sync fix and saved the extra baseline. `mobile/scripts/sync-web-source.ps1` now copies source modules to public/modules (including its one CSS file) and all191 local web/assets files to public/assets, preserving relative paths. Vite architecture/native codec unchanged.

1. Initial web build exit0 (`final-fix-web-build.txt`).
2. Required task-6 wrapper called with `-PriorManifest task-6-layout-mobile-generated.json -OutputManifest final-fix-mobile-generated.json`:guard134 and source copy succeeded, but wrapper used null LASTEXITCODE after a pure PowerShell child and exited before manifest. Follow-up read failed, overall exit1. `final-fix-source-sync.txt` retained. Only6 changed old targets matched their web source SHA;128 unchanged, projection target recorded absent beforehand. Proof `final-fix-sync-recovery-proof.json`, `final-fix-new-target-guard.json`.
3. Transitional call preset LASTEXITCODE=0 and wrote135manifest; root then required correct `$?` handling instead. New `final-fix-source-sync.ps1` uses Stop/throw and immediate `$?`; final135guard succeeded (`final-fix-source-sync-final.txt`). Transitional cap exit0 is historical, not final.
4. Initial sandbox Gradle attempted missing wrapper-distribution download despite --offline, failed exit1 (`final-fix-android-build.txt`). Same command escalated to existing user cache succeeded24s exit0 (`final-fix-android-build-cached.txt`); no install. Both predate final packaging.
5. Packaging preflight306 destinations:10 already existed and exactly matched source,296 absent; preserved `final-fix-packaging-preflight.json`. First copy included114mjs but omitted the one modules CSS; validation failed before manifest/cap. Recovered only after all305 existing outputs matched source, single CSS remained absent (`final-fix-packaging-recovery-preflight.json`). Public module copy corrected to include that file. Recovery scripts initially stopped on locale decoding/default-codepage and on expected transformed index bootstrap line endings; no unknown destination accepted. `final-fix-recover-packaging.py` verifies actual index transformation including CRLF bootstrap, plus current UI/runtime exact source SHA; `final-fix-packaging-recovery-proof.json` records differences.
6. Final web build exit0 (`final-fix-web-build-final.txt`), guarded source sync exit0 (`final-fix-packaging-sync-final.txt`:135 existing+306 resource checks), **431 unique destination manifest** written and verified. Final `npm --prefix mobile run cap:sync` exit0 (`final-fix-cap-sync-final.txt`). Existing classic-script/chunk warnings retained.
7. Final cached offline Gradle exit0, **BUILD SUCCESSFUL26s,217tasks27executed190up-to-date** (`final-fix-android-build-final.txt`). Exact command:

```powershell
$env:JAVA_HOME=(Get-ChildItem -Directory mobile/.toolchain/jdk21|Select-Object -First 1).FullName
$env:ANDROID_HOME=(Resolve-Path mobile/.toolchain/android-sdk).Path
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
& ./mobile/android/gradlew.bat -p mobile/android --offline assembleDebug
```

Final `final-fix-verify-hashes.py` exit0 and `final-fix-artifact-hashes.json` prove:
- runtime source/public/www/Android/APK ZIP bytes all **45b6a7ae6ef75d5bd2f2d9ffb1b388e2ec2d599ba962b91ce6048855abc1ea01**;
- knowledge HTML across allfive **8c6415c3cddbf1f45b227e4fff8ece2c6b580335bc4745ffd286fc8aa3aa224b**;
- six changed/shared source modules match mobile/src and public/www/Android/APK modules;
- all306 copied resource/module files match source/public/www/Android/APK bytes;
- all431 manifest destinations current and matching;
- APK42,922,022bytes SHA **57160cb6da4d0fe770bdb99d86572dabdeeaaf5c64a72d14f3f92bc501b37f73**;
- native state-codec unchanged SHA **d0f4ea2d61ee4a87731003e84b29f4060faab65eb8e474a74e117109f4cff313**.

### Deferred dependency boundary

Static startup dependencies contain no bare package imports. All local static/dynamic paths from knowledge HTML are checked. Deferred bare imports are explicitly classified in two existing modules: ai-advisor-document-parser (jszip/exceljs/pdfjs modules), and ai-advisor-file-tools (docx/exceljs/pptxgenjs/pdf-lib/fontkit). knowledge-extract uses parser directly only in Node; browser loads existing local knowledge-document-runtime.js, whose DOCX parsing actually passed. Embedded knowledge Advisor uses the parent's bundled runtime. Raw standalone Advisor Office attachment/file-generation branches remain an existing unverified/unsupported bare-import boundary; they were not repaired, and no claim of all dynamic attachments is made. No broad dependency installation or new provider call.

## Files and remaining limits

New product module: web/modules/skill-tree-projections.mjs.
New focused tests: web/tests/skill-tree-final-fix.test.mjs; skill-tree-final-fix-browser.test.mjs; skill-tree-final-fix-native.test.mjs; skill-tree-final-fix-placement-browser.test.mjs; skill-tree-final-fix-packaging-browser.test.mjs. No new mobile/tests file.
Existing changes and before/after SHAs: final-fix-changed-existing.json plus extra baseline manifest. Generated paths: final-fix-mobile-generated.json; evidence inventory final-fix-evidence-inventory.json. Root owns diff packaging/re-review.

Fullweb **1056/1088,32fail,exit1** remains historical failed acceptance.32 targeted records resolve22 distinct original failures; remaining ten:2Windows lifecycle/startup,2oldstyle,6pre-feature upload/reminder/PNG product failures. Do not call attribution GREEN. Oldmobile97/97 andskill96 predate this wave. No physical-device install/background/filesystem/touch test, external model, real user storage, commit/push/merge or cleanup. J/Q34 and overall readiness remain DONE_WITH_CONCERNS. Approval pending root's scoped re-review.
