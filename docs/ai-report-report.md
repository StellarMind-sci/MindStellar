# 报告 AI 与样例实施记录

依据：`docs/ai-advisor-design.md`（Q1–Q12 已确认）。只写本任务六个 owned_paths；不修改 HTML、bundle、领域模块或正式默认数据，不使用 Git，不派子代理。

## 执行计划

- [x] 报告引用：先运行失败测试，再导出 `createReportReference(state, {start, end, blocks, today, score})`；投影真实聚合且只包含所选板块，深拷贝并冻结。
- [x] 报告批注：稳定八个 block IDs，按日期范围显示每块最新已批准红笔批注；汇总保留全部历史和手动旧批注，报告只读。
- [x] AI 三栏：未安装前两栏禁用，复制栏始终可用；支持异步、运行时绑定顾问接口，日期和板块多选，保留 buildPrompt 兼容。
- [x] 样例：明确标记独立演示时间表，保留编辑、冲突、周次、幽灵卡等行为，不注入正式数据。
- [x] 验证：负责测试 35/35；扩大回归 257/262，5 个职责外失败已记录，跳过会改写职责外文件的导入浏览器测试；不构建。最终 main 集成 QA 由主执行者负责。

## 已有证据

修改前：`node --test --test-concurrency=2 web/tests/report-experience.test.mjs web/tests/timetable-demo-model.test.mjs`，22/22 PASS。

## 边界决定

工具因 Windows ACL 无法启动，改用 elevated Node 调用 `codex.exe --codex-run-as-apply-patch`，补丁使用 UTF-8 base64 传递；不使用其他写文件技巧。
主 HTML toolbar 文案改为“AI分析”属于主执行者范围。本任务移除学习节奏和目标面板底部两句冗余说明，聚合内核不变。

用户补充确认：引用 `{kind:'report',range,blocks:[ids],data:{blockId:...},createdAt}`；领域批注 `{id,range:{start,end},blockId,comment,score,createdAt,advisorName,status:'approved'}`。runtime `annotate(reference)` 产生 `report.annotate` 提案，√ 后保存；报告不写业务状态。

## 交付路径

- `web/modules/report-experience.mjs`：只读报告、稳定分块、不可变引用、三栏交互和局部样式。
- `web/tests/report-experience.test.mjs`：原聚合、空值、图表、评分算法回调、buildPrompt 兼容和真实 DOM 回归。
- `web/tests/ai-report-analysis.test.mjs`：日期/板块隔离、深冻结、未安装禁用、编辑复制、动态异步回调、卸载门禁、批准红笔及历史、主 HTML 全局 CSS、键盘、错误恢复和迟到模板保护。
- `web/demos/timetable-demo-model.js`：带 `isSample:true` 的七日演示、独立自习计划与空白样例；保留原 demo IDs。
- `web/tests/timetable-demo-model.test.mjs`：几何、冲突、周次、未来幽灵卡、样例标记、跨计划/调用数据隔离。
- `docs/ai-report-report.md`：本记录。

## 接口与语义

`createReportReference(state, {start, end, blocks?, today?, score?})` 同步返回深冻结的 JSON 快照；日期含首尾，不合法范围或空/未知板块抛 `RangeError`。`blocks` 默认全部八项，去重后采用稳定顺序：`learning,goals,subjects,scores,health,tasks,logs,events`。只发送所选板块，不携带 settings、任意 HTML 或未选业务详情。

`data.learning` 为总分钟/小时、次数、学习天数、专注均值与逐日时长；`goals` 为截至今天的目标天数及小时/任务目标；`subjects` 为学科到分钟映射；`scores` 为系统/旧手动评分均值、逐日评分及旧手动批注；`health` 为睡眠运动汇总与记录；`tasks/logs/events` 为相关内容的允许字段投影，不保留源记录的扩展字段。

`initializeReportExperience(api)` 的 `{render,openAI,getText}` 保持不变。每次打开和发送时动态读取 `api.advisor.isInstalled()`，可同步或异步。发送直接调用动态 `api.advisor.annotate(reference)` / `api.advisor.reference(reference)`，不调用旧 `openAIScore` 作为替代，不自动批准或保存。`annotate` 默认当前报告日期范围和全部板块；`reference` 使用用户选定起止日期与多选板块，点击时重读最新业务数据。

DOM 每块唯一 `data-report-block`，只叠加 `status==='approved'`、日期起止与当前报告完全一致的最新 `createdAt` 批注。不同日期粒度的报告不会借用旧批注。历史汇总保留全部范围与状态的领域记录（未批准明确标记），以及所有合法日期的 `dayRecords` 手动旧批注；源历史不排序写回、不覆写、不删除。领域总体评分如产生 `scores` 块批注，自然沿用相同规则。

未安装时前两 tabs 灰色 disabled，显示插件中心安装启用说明；复制栏仍可用。`#report-ai-prompt` 可编辑，下方说明配合外部 AI 使用报告图片。保留原 `buildPrompt(period,range,cur,prv)` 数值空值兼容；迟到模板不会覆盖用户编辑或新弹窗。复制失败不会谎报成功，可手动复制；顾问失败可重试。

## RED / GREEN 证据

工作目录 `E:/Projects/知星MindStellar`；命令：

```powershell
node --test --test-concurrency=2 web/tests/report-experience.test.mjs web/tests/ai-report-analysis.test.mjs web/tests/timetable-demo-model.test.mjs
```

- 有效 RED：32 tests，21 PASS / 11 FAIL，exit 1。失败覆盖缺少 `createReportReference`、三栏、红笔 block/history、样例标记。
- 第一轮 GREEN：32/32，exit 0。
- 键盘补充 RED：`node --test web/tests/ai-report-analysis.test.mjs` 捕获 ArrowRight 不切换；之后实现。
- 最终负责测试 GREEN：35/35，exit 0（38772.817ms）；包括真实 Chrome、主 HTML 全部内嵌全局 CSS、1280×900 与 375×812 布局。
- 聚合及 `createReportModel` 修改前后 SHA256 相同：`dd9241ba872dca64676185cf707ba9a2d2806f649b056eb26119f86a49ac00fd`。
- 补充测试曾有手动控制 Promise 被 CDP `awaitPromise` 等待的测试超时；已修正测试为不返回该 Promise 后重跑通过。布局诊断曾将含 15px 滚动条的 `innerWidth` 当居中基准，实测误差恰为 7.5px；按已有测试改用 `document.documentElement.clientWidth` 后通过，不改变正确的弹窗实现。

## 限制与集成移交

没有构建、提交、发布或修改 HTML/他人模块。主执行者负责主 toolbar “AI分析”文案、runtime 动态回调接线、实际 √ 提案批准链路、bundle 同步及完整 main 页面 QA。本任务已验证模块在主页面真实 CSS 下的布局，但不把模块 harness 当作最终 main 验收。

`npm test` 原脚本为 `node --test --test-concurrency=2 tests/*.test.mjs`。其中 `import-center-browser.test.mjs` 无条件改写职责外的 fixtures 和 tmp 截图，不运行该文件。扩大回归以同样并发运行其余 37 文件，清除 `DEMO_SCREENSHOTS/FORMAL_SCREENSHOTS/EXPERIENCE_SCREENSHOTS` 开关，避免输出职责外截图；不运行 build。

自审采用 requesting-code-review 清单，按用户禁止子代理的约束自行审查；这不等同于独立审查。

## 扩大回归实际结果

工作目录仍为项目根；实际命令：

```powershell
node -e "const fs=require('fs'),cp=require('child_process');const files=fs.readdirSync('web/tests').filter(x=>x.endsWith('.test.mjs')&&x!=='import-center-browser.test.mjs').map(x=>'tests/'+x);const env={...process.env};delete env.DEMO_SCREENSHOTS;delete env.FORMAL_SCREENSHOTS;delete env.EXPERIENCE_SCREENSHOTS;console.log('Running '+files.length+' web test files; excluded import-center-browser.test.mjs (writes outside owned_paths).');const r=cp.spawnSync(process.execPath,['--test','--test-concurrency=2','--test-reporter=spec',...files],{cwd:process.cwd()+'/web',env,stdio:'inherit',windowsHide:true});process.exit(r.status??1);"
```

37 个文件、262 tests，257 PASS / 5 FAIL，exit 1，128961.08ms。此轮不能宣称 web 全套 GREEN。以下错误属于他人写集，未修改：

1. `web/tests/ai-advisor-domain.test.mjs:467` — `task skill node identifiers cannot carry prototype keys into the legacy skill progress map`：Missing expected exception。
2. `web/tests/ai-advisor-domain.test.mjs:472` — `new knowledge card keeps caller calendar date across the UTC midnight boundary`：实际 `2026-10-07`，期望 `2026-10-08`。
3. `web/tests/ai-advisor-settings.test.mjs:9` — `provider requests whitelist configuration and never copy advisor data or secrets`：`secret_in_config`，经过 `normalizeProviderConfig` / `modelConnectionConfig`。
4. `web/tests/ai-advisor-settings.test.mjs:14` — `settings save style and permissions, clear credential input, and label unsupported account usage`：等待 `window.qaConfigured` 超时。
5. `web/tests/ai-companion.test.mjs:216` — `disable, disconnect, uninstall and server stop cancel in-flight work and revoke vault/sessions`：实际 1、期望 0。

扩大回归中本任务三份测试全绿；独立 demo 的真实浏览器编辑/周次/冲突/时间轴/移动布局测试也通过。`integrated health, reports and data settings work at desktop and phone widths` 与 `report image can be copied from local runtime with network blocked` 通过，但它们检验当前已有 main/bundle，不证明本任务未构建源码已正式集成。

## 主 QA scoped fix：前台顾问交接（2026-10-07）

主发现模型请求 pending 时报告 `showModal()` 仍在 top layer 遮住顾问。根因：报告在 `await api.advisor.annotate/reference(ref)` 完成之后才关闭弹窗。

本轮仅调整报告交接顺序：安装状态与引用范围/板块验证成功后，先 `dialog.close()`，再启动并 await 原动态顾问回调。保留 runtime Promise 契约，不要求返回 `{started}`，不修改 runtime/顾问 UI/HTML/bundle。验证失败仍留在报告供修正；顾问回调失败使用已有 toast，绝不自动重开旧报告弹窗。用户可自行再次打开报告。

实际浏览器用例读取真实 `ai-advisor-window.mjs` 及其样式，以 deferred 模型 Promise 执行 `ui.submit()`；在 annotate 与 reference 两条路径均断言回调调用时报告已关闭、pending 时顾问显示且可实际鼠标缩放、点击取消并结束请求。没有用 `.click()` 假装操作被模态遮挡的顾问控件，顾问交互使用 CDP `Input.dispatchMouseEvent`。

本轮修改：`web/modules/report-experience.mjs`、`web/tests/ai-report-analysis.test.mjs`、本记录。没有修改聚合、样例或其他模块。

RED 命令（项目根）：

```powershell
node --test --test-reporter=spec --test-name-pattern="deferred .* handoff|invalid user reference selections" web/tests/ai-report-analysis.test.mjs
```

3 tests / 3 FAIL，exit 1；失败均为 `true !== false`：两个 deferred 回调启动时报告仍 open，及回调失败后报告仍 open。

GREEN 命令（项目根，仅 owned report tests）：

```powershell
node --test --test-concurrency=2 --test-reporter=spec web/tests/report-experience.test.mjs web/tests/ai-report-analysis.test.mjs
```

28/28 PASS，exit 0，31973.6413ms。上述扩大回归属于此前工作，本轮遵守主要求未再运行 full suite；最终集成/构建/集中回归仍由主执行。
