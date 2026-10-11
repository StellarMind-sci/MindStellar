# MindStellar Android Offline Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a separate Capacitor Android project named MindStellar that preserves the original HTML fallback while using SQLite-backed offline persistence and safe local backups.

**Architecture:** Copy the existing single-file UI into `mobile/src/index.html`, add a Vite-bundled native bridge, and adapt the existing `state`/`saveData()` boundary so the page remains visually familiar while mobile storage is row-based SQLite. Filesystem and Share provide private daily backups and user-facing export; strict codecs protect imports.

**Tech Stack:** Capacitor 8, Vite, vanilla HTML/CSS/JavaScript, `@capacitor-community/sqlite`, `@capacitor/filesystem`, `@capacitor/share`, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-09-02-mindstellar-android-migration-design.md`

## Global Constraints

- Do not modify `知星MindStellar-v2-streak.html` or the existing JSON backup files.
- Application display name is `MindStellar`; application ID is `com.mindstellar.study`.
- Android minimum API is 24; first release is offline-only and requires no login.
- Business data is persisted in SQLite entity rows; localStorage is migration fallback only.
- Every persisted row has `id`, `createdAt`, and `updatedAt`.
- Invalid imports never replace the current database.
- No commit, push, PR, signing key, or release publication is performed by this task.

---

### Task 1: Define and test state/backup contracts

**Files:**
- Create: `mobile/src/state-codec.mjs`
- Create: `mobile/src/backup-policy.mjs`
- Test: `mobile/tests/state-codec.test.mjs`
- Test: `mobile/tests/backup-policy.test.mjs`

**Interfaces:**
- `normalizeState(input, defaults, now)` returns a state-shaped object with stable IDs and timestamps.
- `stateToRows(state, now)` returns `{ entities, meta }` rows.
- `rowsToState(rows, defaults)` reconstructs the existing front-end state shape.
- `validateBackup(value)` returns `{ valid, reason }` without mutating input.
- `shouldCreateDailyBackup(lastBackupDate, today)` returns a boolean.

- [ ] Write tests for nested timestamps, round-trip preservation, update/delete row identity, invalid backup rejection, and daily idempotence.
- [ ] Run `node --test tests/state-codec.test.mjs tests/backup-policy.test.mjs`; verify RED because the modules do not yet exist.
- [ ] Implement the minimal pure codec and policy modules.
- [ ] Run the focused tests and the full `npm test`; verify GREEN.

### Task 2: Implement SQLite repository and backup service

**Files:**
- Create: `mobile/src/sqlite-repository.mjs`
- Create: `mobile/src/backup-service.mjs`
- Test: `mobile/tests/sqlite-repository.test.mjs`
- Test: `mobile/tests/backup-service.test.mjs`

**Interfaces:**
- `createRepository({ sqlite, defaults, now })` exposes `init()`, `loadState()`, `saveState(state)`, `flush()`, and `replaceState(state)`.
- `createBackupService({ repository, filesystem, share, now })` exposes `ensureDailyBackup()`, `exportBackup()`, and `importBackup(text)`.

- [ ] Write fake-DB tests proving schema creation, serial write ordering, immediate save scheduling, replacement transaction, and failure-safe behavior.
- [ ] Run focused repository tests and verify RED.
- [ ] Implement schema creation, row upserts/deletes, serialized writes, metadata, and SQLite version migration.
- [ ] Run repository tests and verify GREEN.
- [ ] Write backup service tests proving daily backup is once per day, export uses current state, invalid import performs no write, and valid import backs up before replacement.
- [ ] Run the focused backup tests and verify RED, then implement Filesystem/Share orchestration and verify GREEN.

### Task 3: Scaffold Capacitor/Vite mobile project

**Files:**
- Create: `mobile/package.json`
- Create: `mobile/vite.config.mjs`
- Create: `mobile/capacitor.config.ts`
- Create: `mobile/src/main.mjs`
- Create: `mobile/src/native-bridge.mjs`
- Create: `mobile/src/index.html` by copying the original UI before patching only the mobile boundary.
- Create: `mobile/README.md`

**Interfaces:**
- `main.mjs` bundles html2canvas and the native bridge dependencies.
- `native-bridge.mjs` exposes `window.MindStellarNativeModuleReady` and starts SQLite-backed storage only on native platforms.
- Browser mode keeps a development fallback but does not replace mobile SQLite behavior.

- [ ] Add package scripts for `test`, `build`, `cap:sync`, `android:build`, and `android:open`.
- [ ] Copy the original HTML to `mobile/src/index.html`; leave the root HTML byte-for-byte unchanged.
- [ ] Add the bridge bootstrap hook and replace only the mobile copy's persistence initialization.
- [ ] Install pinned Capacitor/plugin dependencies and run `npm test` plus `npm run build`.
- [ ] Run `npx cap add android` and `npx cap sync` when the dependencies and Android platform are available; otherwise record the exact blocker.

### Task 4: Integrate backup UI and mobile adaptations

**Files:**
- Modify: `mobile/src/index.html`
- Modify: `mobile/src/native-bridge.mjs`
- Test: `mobile/tests/mobile-contract.test.mjs`

**Interfaces:**
- Existing backup buttons call native `exportBackup()`/`importBackup()` adapters without changing the root HTML.
- Startup awaits storage readiness before existing `renderAll()` and settlement logic.

- [ ] Add failing contract checks for native bootstrap, backup buttons, no core CDN dependency, and narrow-screen CSS rules.
- [ ] Run the contract test and verify RED.
- [ ] Implement startup gating, legacy migration, daily backup, import/export handlers, and touch-safe CSS.
- [ ] Run contract tests and build; verify GREEN.

### Task 5: Verify Android packaging boundary and document handoff

**Files:**
- Modify: `mobile/README.md`
- Create: `mobile/.gitignore`

- [ ] Run full `npm test` and `npm run build`; capture exit codes and test counts.
- [ ] Run `npx cap sync` and `npx cap build android` if Android SDK/Gradle are present; otherwise verify the project configuration and report the missing toolchain without claiming an APK.
- [ ] Audit changed paths to confirm the original HTML and existing JSON files are unchanged.
- [ ] Document project structure, Android build steps, expected APK locations, SQLite data/recovery flow, and actual verification evidence.
