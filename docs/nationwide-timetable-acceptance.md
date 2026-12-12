# 全国高校教务目录与课表导入改造验收

**2026-11-21 更新。** 以下按日期保留原验收记录，以本节为最新状态。

| 项目 | 实际结果 |
| --- | --- |
| Chrome 正式网址回传 | 隔离 Chrome for Testing 159 加载真实 MV3，访问 `https://mindstellar.pages.dev/`，通过知星打开测试教务页。2.0.0 在扩展已有脱敏课表时重现“没有接收端”。2.0.1 自动发现原标签，点击回传出现预览，确认前课表状态与操作前逐字相同。点击导入为新计划后刷新，读回 29 张课程卡。测试使用扩展会话里的安徽师大样本，学校账号采集不在本次测试内。 |
| 用户 Chrome | 已将实际加载的解压目录 `web/downloads` 中与旧包一致的五个文件更新为 2.0.1。该浏览器的运行时重载尚未确认。重新加载“知星 Browser”后刷新原知星标签，再进入教务导入。 |
| 安卓系统选文件 | 11-19 vivo V2190A 系统选文件 → 预览一条 → 确认保存 → 冷启动读回周一第 1、3 周 QA-1。 |
| 安卓分享 | 11-19 vivo 文件管理 → 分享至知星 → 预览一条 → 确认保存 → 冷启动读回周二第 2、4 周 QA-2，第一份仍在。另一个系统文件管理器 DocumentsUI 在分享面板投递前有机型错误。11-21 复查证据文件，本轮 ADB 列表为空。 |
| 云端目录 | 使用 Supabase 只读 SQL 在 MindStellar 项目核对：3196 个身份、2737 个入口、2361 所有登录地址、186 所有教务部门地址、71 所有官方导航登录证据、0 所标记实测。 |
| Windows | 浏览器启动分类、客户端预览回执 2/2，打包测试 2/2。真 Electron 窗口首轮初始化超时，单独重跑通过。真实校园登录至原客户端全程待验。 |
| Edge | 隔离 Edge 加载扩展，实际本机 HTTP 回传、重复发送、解析失败重试及关闭重开测试通过。 |
| 插件市场 | 本地市场浏览器回归通过。正式站点的市场运行包未检出新版外部扩展条目特征，2.0.1 ZIP 和目录 JSON 路径实测返回 HTML 首页。已修复静态构建漏装 ZIP，本次未部署网站或发布两家外部商店。 |

正式站点的页面接收旧格式的课表事件，且没有新版 ACK 回执。2.0.1 在正式站点精确来源自动加载教务接收脚本，其他自定义 HTTPS 来源仍需逐站授权。扩展同时提供新旧事件字段，并以明确回执或当前接收面板中新生成的可确认预览判定成功。

[正式网页预览截图](../tmp/browser-return-20261121/production-preview.png) · [安卓冷启动证据](../tmp/phone-import-20261119/reopened.json) · [修复版扩展](../web/downloads/mindstellar-browser-2.0.1.zip)

从项目根目录运行以下对照验收。需要 Python Playwright 和 Chrome for Testing，可通过 `EXTENSION_BROWSER` 指定可执行文件。

```powershell
python web/tests/browser-production-return.qa.py --baseline
python web/tests/browser-production-return.qa.py
node --test web/tests/browser-official-receiver.test.mjs web/tests/browser-extension.test.mjs web/tests/university-http.test.mjs
```

日期：2026-11-18。工作区增量交付，保留原有未提交改动；未提交 Git、未发布生产服务、未操作浏览器商店账号。

## 1. 全国高校目录

教育部2026年名单：3196所（普通2952、成人244），十位学校标识码为身份主键。批量读取两个MIT来源的3566、1542行原始记录，归一名称匹配、去重及冲突待核验；不逐校硬编码。

最终快照：2361所学校有登录地址；186所学校有教务部门官网；71所登录入口有官方导航证据；共2737个入口。实际HTTP可达232个入口，涉及174所学校；2442个未检查，63个已检查但未确认可达。1984条来源记录待核验。可尝试仅表示有公共登录地址，不保证连通或解析。本次真实学校账号读取成功为0，不把目录收录或第三方兼容声明当作成功。

安徽师大原有已验证链路继续保留，脱敏样本312个独立课程发生记录回归通过；历史验证与本次目录批量测试分开统计。

交付：`supabase/university-directory.sql`、`web/scripts/university-*.mjs`、`university-parse-moe.py`、原始来源/许可/哈希快照、`web/data/university-coverage.json`、`web/assets/university-directory.json`。人工确认记录重跑保留。后端GET `/api/universities?q=` 与公共备用快照供各端搜索；目录失败仍可输入网址和导入文件。

来源和完整重跑步骤见 [目录说明](university-directory.md)。数据库迁移尚未在真实Postgres实例执行，生产数据发布待管理员执行迁移和批量发布命令。

## 2. 知星Browser

统一MV3测试包：`web/downloads/mindstellar-browser-2.0.0.zip`。教务读取、JSON导出、心流连接分模块启用；复用知星已有心流规则。EAMS按系统路由和解析版本复用，安徽师大保持严格来源校验，其他学校不自动升级验证等级。未知系统保留主动读取可见表格和文件兜底。

回传使用requestId和页面解析ACK；无接收端、解析失败、关闭页面均明确反馈，已读数据保留以便重试/下载。多标签需明确目标，不把关闭目标的数据发送到其他标签。只有进入预览才确认成功。

旧扩展迁移、模块扩展说明及权限见 [扩展说明](browser-extension.md)、[隐私说明](browser-privacy.md)。无法替用户禁用已安装的旧扩展；已有旧会话需停用旧包并刷新页面，新版包含接管和去重保护。未完成所有旧版本组合的并存实机验收。

## 3. 市场与分端入口

线上HTTPS页面已增加“连接当前知星网页”：用户主动授权精确网站来源后注册接收脚本；行为测试通过，真实线上部署回传尚未端到端验收。

应用内现有插件市场已增加外部浏览器扩展类型，时间表导入使用相同安装弹窗与连接探测。未设置虚假的外部商店链接，界面显示“尚未上架”。Windows可选Chrome/Edge，打开扩展管理页由用户加载测试包；网页显示对应浏览器操作方式。打开页面不标记为已安装。

Windows教务打开创建仅回环、随机令牌的临时接收页，收到数据后等待原客户端预览确认；保留文件选择与拖放。安卓使用系统文件选择器及ACTION_SEND文件分享，复用同一个`importTimetableFile(File)`解析和预览；安卓隐藏桌面扩展安装入口。

外部商店状态：未提交、未审核、未上架。[商店材料](browser-store-submission.md)含具体账号、政策URL、联系信息等发布条件。实际Chrome/Edge详情URL必须在商店发布后配置，不能以商店首页代替。

## 4. 操作与数据保护

- 空网址、裸域名、非法协议/凭据网址、弹窗阻止、未安装浏览器及启动失败分别处理；只自动填充有核验依据的学校入口，优先登录系统。
- 自动接收仅进入预览，由用户确认保存；关闭、切换及重复点击有确认回执和去重。保存失败恢复原课表，不修改心流数据。
- 回归覆盖学期日期、周次/单双周、非连续节次、作息映射、地点、预览纠正、保存重开、重复导入、来源更新、手动编辑/删除保护、取消和保存失败。
- 已实际检查桌面与390px窄屏课表、市场、安装弹窗；课表预览含暗色场景。证据：`tmp/academic-preview-desktop.png`、`tmp/academic-preview-narrow-dark.png`、`tmp/browser-install-narrow.png`、`tmp/university-search-desktop.png`、`tmp/university-search-narrow.png`。

## 可复现验证

在仓库根目录运行：

```powershell
node web/scripts/build-imports.mjs
node web/scripts/build-workspace.mjs
node web/scripts/build-browser-extension.mjs
node --test web/tests/academic-adapters.test.mjs web/tests/academic-sync.test.mjs web/tests/academic-url.test.mjs web/tests/university-http.test.mjs web/tests/university-directory.test.mjs web/tests/browser-extension.test.mjs desktop/tests/academic-browser.test.mjs
node --test web/tests/academic-browser.test.mjs web/tests/browser-import-receiver.test.mjs web/tests/plugin-marketplace-browser.test.mjs web/tests/university-import-browser.test.mjs
node --test web/tests/browser-extension-edge.test.mjs
```

第一组27项通过（后续扩展增加HTTPS授权用例，数量以运行结果为准）。第二组4项真实Chrome网页测试通过。Edge真实MV3扩展装载、HTTP回传、重试与渲染证据见扩展说明；这些使用脱敏样本，不是新增学校登录验收。

Windows实际Electron窗口和打包stage回归通过，原生浏览器查找/错误与回传令牌测试通过；未把这等同于带学校账号的完整实机闭环。Chrome正式版当前测试环境不接受命令行装载扩展，扩展手动安装验收仍待完成。安卓构建结果见原生交付说明，未连接设备，不声称真机分享成功。

## 最终构建及未完成项

安卓 `assembleDebug --offline` 成功，217 tasks；文件接入、SQLite课表保护等6/6通过，原生针对测试4/4，Windows实际窗口与stage3/3。APK为 `mobile/android/app/build/outputs/apk/debug/app-debug.apk`，SHA256 `A19BBD5B8042FB10146AC6770EA8043FF52FEDDD9BFFF02A262018765F27DFB8`。已核对包内目录快照和导入模块与最终web源一致。未连接安卓设备。

扩展最终路由、心流、安装器20/20；真实Edge扩展1/1。ZIP两次构建哈希一致：`732F6DFE43B59F79C58C7110C247BDB3E43898CBAE2F9BD7AFEA3652F9828ADB`。品牌128px图标及1280×800宣传截图已备齐。

任务2仍有范围缺口：来源系统标签覆盖topology 942所、zhengfang 630所、qiangzhi 309所（同校可能涉及多个系统，标签不代表本项目兼容）。本轮完成EAMS同版本复用与通用表格读取，尚未完成这些高覆盖系统各版本的专用适配；需要版本明确的脱敏课表样本和真实账号验收。

任务1数据库执行、任务3商店发布、任务4Chrome扩展手动安装/安卓真机/真实线上及桌面教务登录闭环尚未验收。因此本次不能宣称四项全部完成。

## 2026-11-19 安卓真机补验

在 vivo V2190A 上通过 `adb install -r` 更新既有 `com.mindstellar.study`，返回 `Success`。测试使用上列 SHA256 对应的调试 APK。应用使用 SQLite，导入前时间表中有 0 份计划。

| 真机操作 | 确认前 | 导入为新计划并强制停止、冷启动后的读回结果 |
| --- | --- | --- |
| 点击「选择课表文件」，在系统下载目录选择 `MSQA-1119-picker.json` | 预览 1 条，仍有 0 份计划 | `MSQA-1119-picker`，周一，第 1、3 周，QA-1 |
| 在 vivo「文件管理」长按 `MSQA-1119-share.json`，点「分享 → 知星 MindStellar」 | 预览 1 条，仍只有第一份计划 | `MSQA-1119-share`，周二，第 2、4 周，QA-2；第一份计划亦保留 |

两份计划的学期起始日均为 2026-11-16，第 1–2 节，08:00–09:40。保存前后及冷启动读回的计划 ID 一致。两份测试计划和下载目录中的 JSON 保留在手机上。[选择文件预览](../tmp/phone-import-20261119/picker-preview.png)、[vivo 分享面板](../tmp/phone-import-20261119/share-chooser.png)、[分享预览](../tmp/phone-import-20261119/share-preview.png)、[冷启动读回字段](../tmp/phone-import-20261119/reopened.json)。

设备差异：同机 Android DocumentsUI 的「下载」列表发起分享时，系统 `ChooserActivity` 解析 `msf:` 文档编号抛出 `NumberFormatException`，在投递给知星前退出。vivo 自带文件管理器的分享路径通过。此次补验覆盖上述 JSON 文件。
