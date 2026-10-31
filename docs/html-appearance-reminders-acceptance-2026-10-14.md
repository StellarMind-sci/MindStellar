# HTML 外观与提醒阶段验收 — 2026-10-14

状态：本阶段已完成。范围为已确认的 Q1–Q25 HTML 网页功能。使用当前 checkout；没有提交、推送或发布，没有修改原生工程。

## 交付能力

- 外观：跟随系统/浅色/深色缩略图；预设和自定义主题保存、复制、删除、导入/导出；背景与强调色的二维调色、色相及 HEX；实时预览和保存失败回滚。没有前景设置或对比度提示。
- 字体：系统、离线内置无衬线/衬线、本地 TTF/OTF/WOFF2；设备 IndexedDB 持久化。字号独立为 10–30px。计时数字保留等宽，主题导出不包含字体二进制。
- 所有正式模块及聊天接入主题与字号；保留课程颜色和语义颜色。删除指定语音辅助文案，数据管理标题/操作补齐 SVG 图标。
- 提醒中心：独立设置入口、列表、历史、全局偏好；任务、事件、重要日子、课表时间卡和自定义来源；任务/事件/课表就地创建同一规则。
- 调度：相对开始/结束、多偏移、单次/每天/指定星期/每月/每年/每 N 天或周、结束日期/次数、无效月日策略、固定时区。自定义可选结束钟点；任务和事件新增可选钟点；仅日期来源使用可配置默认钟点。
- 条件：学习分钟、完成任务数、时长目标完成率、无学习/健康记录、到时未完成及专注/任务/课表事件；全部/任一、边沿、重复间隔、每日上限。
- 处理：应用内与当前设备通知、静默/声音/振动/语音组合、勿扰、错过汇总、过时课表仅留历史、稍后/合并/跳过/暂停、定位来源、任务/事件完成写回。
- 持久化：跨标签 Web Locks 去重；完成来源、SP 奖励和历史处理在同一事务提交。重要日子稳定 ID 迁移、备份恢复保留新字段；严格验证坏备份并兼容旧备份。

## 验证证据

### 构建

`npm run build --prefix web` 成功，重新生成 import、timetable management、workspace 浏览器脚本。
日志：`tmp/oct14-final-build.log`。

### 纯逻辑与已有契约：75/75 通过

```powershell
node --test web/tests/reminders-domain.test.mjs web/tests/reminders-runtime.test.mjs web/tests/reminders-backup.test.mjs web/tests/reminders-adapter.test.mjs web/tests/appearance-settings.test.mjs web/tests/navigation-settings.test.mjs web/tests/page-settings-runtime.test.mjs web/tests/settings-shell-contract.test.mjs web/tests/timetable-management-shell.test.mjs
```

日志：`tmp/oct14-pure-regression-final.log`。包括调度/边沿/课表例外/时区/勿扰/补发/稍后合并、存储失败、恢复删除语义、迁移、SP 与完成日期幂等性、旧设置及课表契约。

### 隔离浏览器与数据管理回归：23/23 通过

```powershell
node --test --test-concurrency=1 web/tests/appearance-formal-integration.test.mjs web/tests/appearance-settings-browser.test.mjs web/tests/appearance-fonts-browser.test.mjs web/tests/reminders-integration.test.mjs web/tests/reminders-multitab.test.mjs web/tests/reminders-browser.test.mjs web/tests/data-management.test.mjs
```

日志：`tmp/oct14-browser-regression.log`，约 135 秒。该批次包含真实浏览器用例和数据管理纯逻辑用例，不代表全仓库测试数量。

正式 HTML 验证了浅/深、自定义蓝色、真实模块卡片、衬线字体、10/30px、390px 宽度、聊天窗口边界和数据管理图标；无页面横向溢出或未捕获脚本异常。离线中文字体、真实 WOFF2 上传与刷新、错误导入和存储失败均有浏览器覆盖。

同一隔离浏览器的两个真实标签页使用原生 Web Locks；同时 tick 仅一次投递，完成旧任务保留另一标签页的新任务，SP 不重复；主题同步不重载页面；通知权限拒绝后编辑仍可使用。系统通知由测试替身接收，没有向真实系统投递。

最后完成日期修复后重新构建，并重复运行 `reminders-integration.test.mjs` + `reminders-multitab.test.mjs`：**5/5 通过**，日志 `tmp/oct14-final-actions.log`。真实历史按钮验证来源卡片刷新，不只调用公开 API。

补充主题计算样式验证：`theme-propagation.test.mjs` + `theme-colors.test.mjs` **4/4 通过**；覆盖图表类别区分、计时等宽、跨模块准确字号缩放。

## 审查与修复

独立审查发现的问题均修复并复核：中灰背景文字对比度不足、混合事件条件绕过边沿、课表次数限制按日期重置、锁外来源完成覆盖他标签数据、真实 UI 完成后来源卡片未刷新。

补充回归修复：恢复旧备份不得复活已删除提醒、首次迁移稳定 ID 不被旧存储覆盖、重复完成不得改写原完成日期。关键失败均先复现为 RED，再验证 GREEN。

## 网页能力边界

网页关闭后不保证准时投递，返回时补处理；没有添加原生后台调度或跨设备同步。系统通知需用户授权，声音/振动/语音受浏览器及设备限制。不支持 Web Locks 的环境停用调度并显示说明。测试使用独立临时浏览器资料，未修改用户真实学习数据。

没有重跑包含无关 AI/服务模块的整个仓库测试套件；以上是与本阶段变更对应的定向验收。

## 正式页面截图

- [浅色外观设置](qa/2026-10-14/appearance-light-desktop.png)
- [390px 深色学习钟，30px 字号](qa/2026-10-14/learning-clock-dark-30.png)
- [390px 深色聊天，30px 字号](qa/2026-10-14/chat-dark-30.png)
