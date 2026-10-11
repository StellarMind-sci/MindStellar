# MindStellar 网页端一期导航与设置工作区 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改变 Android 和课表导入功能的前提下，让网页端形成可直接打开、可配置首页页面的 v1.0 导航与设置工作区。

**Architecture:** 用一个经典脚本（非 ES module）承载设置状态迁移和页面排序纯逻辑，使设置在 `file://` 环境下不依赖 `window.MindStellarModules`。HTML 保持主应用入口，负责设置工作区 DOM、图标和交互；纯状态逻辑通过 CommonJS 导出以供现有 Node 测试直接验证。

**Tech Stack:** 原生 HTML/CSS/JavaScript、Web Speech API、Node 内置 `node:test`、现有网页端 localStorage 保存逻辑。

**Spec:** `docs/superpowers/specs/2026-09-07-mindstellar-web-phase-1-settings-design.md`

## Global Constraints

- 仅修改 `web/` 与网页端文档/测试；不得修改根目录原始 HTML 或 `mobile/`。
- 不处理学校网页、PDF、AI 三种课表导入。
- 不开发知识库/技能树内容，不实现外观或提醒设置。
- 设置不属于首页顶部标签；入口只能是品牌区无文字齿轮。
- 首页导航标签必须“图标在上、名称在下”。
- 页面设置右侧必须具有“首页展示”和“未展示”两个横向卡片栏，支持鼠标与触屏跨栏排序。
- 不初始化 Git、不提交、不发布；当前工程没有 Git 元数据。

---

### Task 1: 建立可直接运行的页面设置状态核心

**Files:**
- Create: `web/scripts/page-settings-runtime.js`
- Create: `web/tests/page-settings-runtime.test.mjs`
- Modify: `web/tests/navigation-settings.test.mjs`

**Interfaces:**
- Produces `window.MindStellarPageSettings` 与 CommonJS 导出对象。
- Produces `normalizeSettings(value)`, `getHomepageTabs(settings)`, `getHiddenPageOrder(settings)`, `movePage(settings, pageId, zone, index)`, `setDefaultPage(settings, pageId)`, `setPluginStatus(settings, pluginId, status)`。
- Consumes legacy `visibleTabs`、`tabOrder`、`enabledModules`、`settings.plugins`。

- [ ] **Step 1: 写失败测试，锁定迁移与排序契约。**

```js
import runtime from '../scripts/page-settings-runtime.js';

test('migrates legacy tabs into visible and hidden page zones', () => {
  const settings = runtime.normalizeSettings({
    defaultPage: 'report',
    visibleTabs: ['timetable', 'learning-clock', 'report', 'settings'],
    tabOrder: ['report', 'learning-clock', 'timetable', 'settings'],
    enabledModules: ['health', 'events', 'tree'],
  });
  assert.deepEqual(runtime.getHomepageTabs(settings), ['report', 'learning-clock', 'timetable']);
  assert.deepEqual(runtime.getHiddenPageOrder(settings), ['health', 'events']);
  assert.equal(settings.defaultPage, 'report');
  assert.equal(settings.plugins['skill-tree'].status, 'not-installed');
});
```

- [ ] **Step 2: 运行测试，确认因运行时脚本不存在而失败。**

Run: `node --test web/tests/page-settings-runtime.test.mjs`

Expected: FAIL，提示无法导入 `page-settings-runtime.js`。

- [ ] **Step 3: 实现 UMD 状态核心。**

```js
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MindStellarPageSettings = api;
}(globalThis, function () {
  const PAGE_IDS = ['timetable', 'learning-clock', 'report', 'health', 'events'];
  const PLUGIN_IDS = ['knowledge-base', 'skill-tree'];
  return { normalizeSettings, getHomepageTabs, getHiddenPageOrder, movePage, setDefaultPage, setPluginStatus, PAGE_IDS, PLUGIN_IDS };
}));
```

实现规则：剔除 `settings` 和旧 `tree` 顶部标签；将旧 `tree` 转为 `skill-tree` 插件默认未安装；保留旧顺序；移动默认页到隐藏栏时自动回退为首页栏第一个页面；拒绝移走唯一首页页。

- [ ] **Step 4: 追加移动与默认页测试并运行。**

```js
test('moves cards across zones and keeps a valid default page', () => {
  const before = runtime.normalizeSettings();
  const hidden = runtime.movePage(before, 'report', 'hidden', 0);
  assert.deepEqual(runtime.getHomepageTabs(hidden), ['timetable', 'learning-clock']);
  assert.deepEqual(runtime.getHiddenPageOrder(hidden).slice(0, 1), ['report']);
  assert.equal(runtime.setDefaultPage(hidden, 'report').defaultPage, 'timetable');
});
```

Run: `node --test web/tests/page-settings-runtime.test.mjs web/tests/navigation-settings.test.mjs`

Expected: PASS；更新旧导航测试，使其不再期待 `settings` 或 `tree` 出现在首页标签。

- [ ] **Step 5: 记录本任务无提交。**

工程没有 `.git`；不初始化仓库、不创建提交。

### Task 2: 建立独立设置工作区与可靠初始化

**Files:**
- Modify: `web/知星MindStellar-v1.0.html:head module imports, topbar, #page-settings, v1EnsureState/v1RenderNavigation/v1SetSettings/v1RenderSettings`
- Create: `web/tests/settings-shell-contract.test.mjs`

**Interfaces:**
- Consumes `window.MindStellarPageSettings`。
- Produces `openSettings()`, `closeSettings()`, `selectSettingsSection(sectionId)`, `renderSettingsWorkspace()`。
- Produces setting section IDs: `pages`, `functions`, `plugins`, `other`。

- [ ] **Step 1: 写失败的 HTML 外壳契约测试。**

```js
const html = await readFile(new URL('../知星MindStellar-v1.0.html', import.meta.url), 'utf8');
assert.match(html, /<script src="\.\/scripts\/page-settings-runtime\.js"><\/script>/);
assert.doesNotMatch(html, /data-page="settings"/);
assert.match(html, /aria-label="打开设置"/);
assert.match(html, /data-settings-section="pages"/);
assert.match(html, /data-settings-section="functions"/);
assert.match(html, /data-settings-section="plugins"/);
assert.match(html, /data-settings-section="other"/);
```

- [ ] **Step 2: 运行契约测试，确认当前 HTML 仍有顶部设置标签且缺少经典运行时。**

Run: `node --test web/tests/settings-shell-contract.test.mjs`

Expected: FAIL。

- [ ] **Step 3: 改造 HTML 入口与初始化路径。**

在 `<head>` 中将 `page-settings-runtime.js` 作为经典脚本置于 ES module 脚本之前；保留现有课表模块但不得让其加载失败阻断设置功能。品牌区加入带 `aria-label="打开设置"` 的齿轮按钮；删除静态和动态顶部设置标签。将 `#page-settings` 改为：左上 `←`、四个分类按钮、右侧 `#settings-workspace-content`。

```js
function v1SettingsRuntime() {
  return window.MindStellarPageSettings;
}

function openSettings() {
  v1LastAppPage = document.querySelector('.page.active')?.id?.replace('page-', '') || state.settings.defaultPage;
  switchPage('settings');
  selectSettingsSection(v1SettingsSection || 'pages');
}

function closeSettings() {
  switchPage(v1LastAppPage || state.settings.defaultPage || 'timetable');
}
```

`v1EnsureState()` 必须迁移旧设置；`v1RenderNavigation()` 仅渲染 `getHomepageTabs(state.settings)`；`v1SetSettings()` 必须规范化、保存、重渲染导航和设置面板。任何运行时缺失都显示短错误提示，不得留下空白面板。

- [ ] **Step 4: 运行静态与语法检查。**

Run: `node --test web/tests/settings-shell-contract.test.mjs && node --check web/scripts/page-settings-runtime.js`

Expected: PASS。

- [ ] **Step 5: 记录本任务无提交。**

工程没有 `.git`；不初始化仓库、不创建提交。

### Task 3: 实现“页面”双栏拖动与默认页交互

**Files:**
- Modify: `web/知星MindStellar-v1.0.html: settings CSS and renderSettingsWorkspace()`
- Modify: `web/tests/page-settings-runtime.test.mjs`
- Modify: `web/tests/settings-shell-contract.test.mjs`

**Interfaces:**
- Consumes `movePage(settings, pageId, 'homepage' | 'hidden', index)`。
- Produces `renderPagesSettingsPanel()`, `bindPageDragAndDrop()`, `setSettingsDefaultPage(pageId)`。
- DOM contract: `data-page-zone="homepage"`, `data-page-zone="hidden"`, `data-page-id`, `data-settings-action="default-page"`。

- [ ] **Step 1: 写失败测试，覆盖同栏排序、跨栏移动和唯一首页保护。**

```js
test('reorders homepage tabs and refuses to remove its final page', () => {
  const one = runtime.normalizeSettings({ homepageTabs: ['timetable'], hiddenPageOrder: ['report'] });
  assert.deepEqual(runtime.getHomepageTabs(runtime.movePage(one, 'timetable', 'hidden', 0)), ['timetable']);
  const moved = runtime.movePage(runtime.normalizeSettings(), 'report', 'homepage', 0);
  assert.deepEqual(runtime.getHomepageTabs(moved).slice(0, 1), ['report']);
});
```

- [ ] **Step 2: 运行测试，确认拖动状态逻辑在实现前失败。**

Run: `node --test web/tests/page-settings-runtime.test.mjs`

Expected: FAIL，缺少 `movePage` 所需行为。

- [ ] **Step 3: 实现页面双栏 UI。**

右侧页面面板固定渲染两块：`首页展示` 和 `未展示`。卡片包含语义 SVG、名称、拖动把手；首页卡片含可访问的主页图标按钮。桌面使用 `dragstart/dragover/drop`，触屏使用 Pointer Events 识别目标栏和插入位置。两条路径最终只调用同一个 `movePage()`，然后立即 `saveData()` 和重新渲染。

```js
function setSettingsDefaultPage(pageId) {
  state.settings = v1SettingsRuntime().setDefaultPage(state.settings, pageId);
  saveData();
  renderSettingsWorkspace();
}
```

禁止在卡片上再渲染“顶部显示”“启用”等冗余文字；用拖动区域位置和图标状态表达。

- [ ] **Step 4: 增加 DOM 契约并运行测试。**

```js
assert.match(html, /data-page-zone="homepage"/);
assert.match(html, /data-page-zone="hidden"/);
assert.match(html, /data-settings-action="default-page"/);
```

Run: `node --test web/tests/page-settings-runtime.test.mjs web/tests/settings-shell-contract.test.mjs`

Expected: PASS。

- [ ] **Step 5: 记录本任务无提交。**

工程没有 `.git`；不初始化仓库、不创建提交。

### Task 4: 实现“功能”和“插件”分类，不实现插件内容

**Files:**
- Modify: `web/知星MindStellar-v1.0.html: V1 page metadata, settings renderer, plugin handlers`
- Modify: `web/scripts/page-settings-runtime.js`
- Modify: `web/tests/page-settings-runtime.test.mjs`
- Modify: `web/tests/settings-shell-contract.test.mjs`

**Interfaces:**
- Produces `openTemporaryFunction(pageId)`, `pinFunctionToHomepage(pageId)`, `installPlugin(pluginId)`, `uninstallPlugin(pluginId)`。
- Plugin IDs are exactly `knowledge-base` and `skill-tree`.

- [ ] **Step 1: 写失败测试，锁定“功能临时打开 + 固定”和技能树状态。**

```js
test('keeps skill-tree as an uninstalled plugin and pins a hidden function only on request', () => {
  const before = runtime.normalizeSettings();
  assert.equal(before.plugins['skill-tree'].status, 'not-installed');
  const after = runtime.movePage(before, 'health', 'homepage', 3);
  assert.ok(runtime.getHomepageTabs(after).includes('health'));
  assert.equal(runtime.getHiddenPageOrder(before).includes('health'), true);
});
```

- [ ] **Step 2: 运行测试，确认插件目录和技能树状态尚不完整。**

Run: `node --test web/tests/page-settings-runtime.test.mjs`

Expected: FAIL。

- [ ] **Step 3: 实现分类面板与状态变更。**

功能页只列出隐藏的内置页面（作息、事务）。卡片主体调用 `openTemporaryFunction`，该函数切换页面但不修改 `homepageTabs`；卡片上的 `＋` 调用 `pinFunctionToHomepage`，将项目放入首页栏末尾。

插件页只渲染知识库、技能树两张卡。安装/卸载仅写入 `settings.plugins[pluginId].status`，不得创建技能树页面、不得改变首页标签；知识库既有内容文件不在本任务改动。

- [ ] **Step 4: 更新 HTML 契约与全套设置测试。**

Run: `node --test web/tests/page-settings-runtime.test.mjs web/tests/navigation-settings.test.mjs web/tests/settings-shell-contract.test.mjs`

Expected: PASS，且断言 HTML 包含 `skill-tree`、`data-settings-section="plugins"` 与功能卡片 `＋` 操作。

- [ ] **Step 5: 记录本任务无提交。**

工程没有 `.git`；不初始化仓库、不创建提交。

### Task 5: 将语音选择和试听并入“其他”

**Files:**
- Modify: `web/知星MindStellar-v1.0.html: existing voice helpers and settings other panel`
- Create: `web/tests/voice-settings-contract.test.mjs`
- Modify: `web/README.md`

**Interfaces:**
- Produces `renderVoiceSettings()`, `refreshSettingsVoices()`, `saveSettingsVoice(uri)`, `testSettingsVoice()`。
- Consumes existing `getPreferredVoice()`, `speak(text)`, `state.voicePreferred`, `speechSynthesis`。

- [ ] **Step 1: 写失败的语音设置 DOM 契约。**

```js
assert.match(html, /data-settings-section="other"/);
assert.match(html, /id="settings-voice-select"/);
assert.match(html, /aria-label="试听语音"/);
assert.match(html, /speechSynthesis/);
```

- [ ] **Step 2: 运行测试，确认“其他”尚未提供内嵌语音控件。**

Run: `node --test web/tests/voice-settings-contract.test.mjs`

Expected: FAIL。

- [ ] **Step 3: 实现语音卡片与降级反馈。**

语音卡片只放一个系统语音 `<select>`、一个喇叭试听按钮和极短状态。监听 `voiceschanged` 后刷新列表；选择变化立即保存 `state.voicePreferred` 并调用 `saveData()`；试听固定文本为“你好，这是 MindStellar 语音测试”。若 API 不存在或语音为空，禁用控件并显示“无可用语音”。外观和提醒只渲染禁用卡片与“暂未开放”。

- [ ] **Step 4: 运行语音与全网页测试。**

Run: `node --test web/tests/*.test.mjs`

Expected: PASS；既有语音逻辑仍使用保存的 `voicePreferred`。

- [ ] **Step 5: 更新网页端使用说明并记录无提交。**

在 `web/README.md` 补充：语音依赖设备/浏览器的离线系统语音，不下载外部语音包。工程没有 `.git`；不初始化仓库、不创建提交。

### Task 6: 进行直接打开与回归验收，冻结一期 HTML

**Files:**
- Modify: `web/README.md`
- Test: `web/tests/*.test.mjs`
- Verify: `web/知星MindStellar-v1.0.html`

**Interfaces:**
- Consumes所有一期实现。
- Produces一期验收记录与下一期课表工程的明确边界。

- [ ] **Step 1: 运行完整自动化测试与语法检查。**

Run:

```powershell
node --test web/tests/*.test.mjs
node --check web/scripts/page-settings-runtime.js
```

Expected: 全部 PASS，零语法错误。

- [ ] **Step 2: 手工验收本地直接打开行为。**

双击打开 `web/知星MindStellar-v1.0.html`，依次验证：齿轮进入设置、`←` 返回、页面双栏拖动、刷新后顺序保持、功能临时打开/固定、插件技能树状态、语音试听。记录失败步骤与浏览器控制台错误；任何设置空白都视为本期阻断问题。

- [ ] **Step 3: 运行原始与移动端边界校验。**

Run:

```powershell
Get-FileHash 知星MindStellar-v2-streak.html -Algorithm SHA256
Get-FileHash mobile/src/index.html -Algorithm SHA256
```

Expected: 原始 HTML 仍为 `2497D5CC166B016892AA4556FC12CAB3559B1C19EC8BAF7ABC34F3E85F94FEFC`；移动端入口未因一期发生改动。

- [ ] **Step 4: 更新 README 的一期状态。**

明确标出：一期已冻结的是导航与设置；课表导入、插件内容、外观、提醒和 Android 同步仍是后续阶段，避免误认为已实现。

- [ ] **Step 5: 交付验收结果，不进行 Android 同步或打包。**

报告测试数量、直接打开验收结果、修改文件、保留的后续边界。工程没有 `.git`；不初始化仓库、不创建提交。