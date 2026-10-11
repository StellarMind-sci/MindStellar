# MindStellar 网页端重构与时间表 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将网页端升级为以“时间表”为默认页、以“学习钟”为核心学习页的 v1.0，并提供可校验的学校网页/PDF/AI 课表导入，为后续 Android 同步建立稳定契约。

**Architecture:** 保留根目录 HTML 作为可回退原始文件，先生成网页端工作副本和独立的纯函数模块。导航/设置/插件状态和时间表数据使用明确的 state 字段；网页、PDF 和 AI 文件都先进入标准化解析器，再经过预览和冲突策略写入。网页端验收后，再将共享页面同步到 Capacitor mobile 工程并接入 Android 返回键。

**Tech Stack:** Vanilla HTML/CSS/JavaScript, Node built-in test runner, Vite build already used by `mobile/`, PDF.js for text extraction, optional OCR adapter, Capacitor App/SQLite for the later mobile sync.

**Spec:** `docs/superpowers/specs/2026-09-06-mindstellar-web-redesign-timetable-design.md`

## Global Constraints

- 根目录原始 `知星MindStellar-v2-streak.html` 保留不覆盖，所有网页端修改先在新的工作副本进行。
- 网页版本显示为 `v1.0`；后续正式修改按 `0.1` 递增。
- `时间表`是默认启动页，但 `settings.defaultPage` 可由用户更改。
- `学习钟`替代“仪表板”；`设置`固定显示；作息、事务、技能树默认隐藏。
- 知识库是可下载/安装插件，未安装时不可使用，安装后才可启用并显示。
- 学校网页、PDF 和 AI 数据统一转换为 `mindstellar.timetable.v1`，错误导入不得写入状态。
- 本轮先完成网页端；网页端验收后才同步 mobile，不直接修改旧 Android 副本。

---

### Task 1: 建立网页端可回退副本与测试入口

**Files:**
- Create: `web/知星MindStellar-v1.0.html`
- Create: `web/modules/timetable-codec.mjs`
- Create: `web/modules/import-policy.mjs`
- Create: `web/tests/timetable-codec.test.mjs`
- Create: `web/tests/import-policy.test.mjs`
- Test: `知星MindStellar-v2-streak.html` SHA-256 before/after

**Interfaces:**
- `normalizeTimetable(value, now)` returns `{ schema, semester, courses }` with stable course IDs and timestamps.
- `validateTimetable(value)` returns `{ valid, reason, timetable }` without mutation.
- `parseAIJson(text)` parses only strict `mindstellar.timetable.v1` JSON.
- `detectTimetableConflicts(courses)` returns overlapping course pairs with semester/week/day/period details.

- [ ] Copy the root HTML to `web/知星MindStellar-v1.0.html` and record the original SHA-256.
- [ ] Add codec tests for required fields, ID/timestamp completion, invalid weekday/period/week rejection, AI JSON code-fence rejection, and conflict detection.
- [ ] Run `node --test web/tests/*.test.mjs`; confirm RED before implementation.
- [ ] Implement the pure codec and policy functions without browser globals.
- [ ] Run the focused tests and verify GREEN; record the root file hash unchanged.

### Task 2: Implement the time-table UI and three import entry points

**Files:**
- Modify: `web/知星MindStellar-v1.0.html`
- Create: `web/modules/timetable-importers.mjs`
- Create: `web/modules/pdf-timetable-adapter.mjs`
- Modify: `web/tests/timetable-codec.test.mjs`

**Interfaces:**
- `createTimetableImporter({ parseHtml, parsePdf, parseAI })` exposes `fromHtml(text)`, `fromPdf(file)`, and `fromAI(text)`; each returns a validated timetable or a structured error.
- `renderTimetablePage(state)` renders the current semester grid without changing state.
- `applyTimetableImport(state, timetable, mode)` supports `append`, `replace-semester`, and `cancel` after preview confirmation.

- [ ] Add failing tests for HTML table normalization, PDF text adapter output, AI JSON import, append/replace behavior, and error return shape.
- [ ] Add `时间表` page as the default page with week navigation, semester selector, current-day highlight, empty state, and import button.
- [ ] Add the import dialog with tabs for学校网页、PDF、AI 数据文件；网页入口包含粘贴 HTML、上传 HTML 和 URL 三种输入。
- [ ] Implement HTML table extraction for copied/saved pages and return a URL/CORS fallback message when direct fetch fails.
- [ ] Implement PDF.js text extraction adapter; keep scanned-PDF OCR as an explicit unsupported/next adapter message until OCR dependency is added.
- [ ] Add AI prompt copy/download action and strict JSON file import.
- [ ] Add preview, missing-field warnings, conflict highlights, and append/replace/cancel confirmation.
- [ ] Run codec/import tests and open the standalone web copy for manual import smoke checks.

### Task 3: Reshape navigation, settings, plugin center, and report AI panel

**Files:**
- Modify: `web/知星MindStellar-v1.0.html`
- Create: `web/modules/settings-state.mjs`
- Create: `web/modules/plugin-registry.mjs`
- Create: `web/tests/navigation-settings.test.mjs`
- Modify: `web/tests/timetable-codec.test.mjs`

**Interfaces:**
- `normalizeSettings(value)` returns `defaultPage`, `enabledModules`, `visibleTabs`, `tabOrder`, and plugin statuses.
- `createPluginRegistry(catalog)` exposes `get(id)`, `install(id)`, `uninstall(id)`, `enable(id)`, and `setVisible(id, visible)`.
- `getVisibleTabs(settings)` returns the ordered tabs with `time-table`, `learning-clock`, `report`, and `settings` as the fixed baseline.

- [ ] Add failing tests for default page, module visibility, plugin-not-installed knowledge-base behavior, and tab ordering.
- [ ] Rename the visible page to“学习钟”, replace `Study Cockpit / v2.0` with `v1.0`, and add internal SVG icons to tabs.
- [ ] Add animated active indicator and reduced-motion fallback; keep keyboard focus visible.
- [ ] Add设置页 with default-page selector, module visibility switches, tab ordering, and version display.
- [ ] Add plugin center manifest for `knowledge-base`, default `not-installed`; hide all knowledge-base entry points until `install()` succeeds.
- [ ] Move existing knowledge-base opening behind the installed plugin registry and preserve its existing data page as the plugin entry.
- [ ] Wrap report AI prompt, score, and template controls in an “AI 分析” collapsed panel; preserve current report rendering and copy buttons.
- [ ] Run navigation/settings tests and manual regression for timer, tasks, report, and existing enabled pages.

### Task 4: Verify web release and synchronize the mobile boundary

**Files:**
- Create: `web/README.md`
- Modify: `mobile/src/index.html`
- Modify: `mobile/src/state-codec.mjs`
- Modify: `mobile/src/native-bridge.mjs`
- Modify: `mobile/tests/mobile-contract.test.mjs`
- Create: `mobile/scripts/sync-web-source.ps1`

**Interfaces:**
- `sync-web-source.ps1` copies the accepted web HTML into the mobile source and applies only the native bootstrap marker.
- Mobile state codec adds timetable rows while preserving existing `entities` and `app_meta` semantics.
- Native Android back handler closes modal, returns to configured default page, or exits when already at the default page.

- [ ] Run all web tests, capture the root HTML hash, and manually verify import preview and default-page setting.
- [ ] Add a sync script that takes the accepted web file as input and fails if the source hash or required marker is missing.
- [ ] Extend mobile codec tests for timetable semester/course round-trip and timestamps.
- [ ] Sync the accepted web UI to mobile, add Android `backButton` handling, and adapt narrow-screen CSS without changing web source behavior.
- [ ] Run `mobile\npm.cmd test`, `mobile\npm.cmd run build`, and `mobile\npm.cmd run cap:sync`.
- [ ] Build/debug-test the APK when Android SDK is available; report the exact output path and device smoke-test result separately from web verification.
