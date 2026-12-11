# 插件市场、目录备份与启动性能验收

范围：2026-11-10 正文 1–5、浏览器注释 1，以及补充的插件搜索、分类标签和第三方包导入。最终验证于 2026-11-11 完成；没有提交、推送、发布或安装原生应用。

## 按原编号核对

| 原要求 | 结果 | 验证 |
|---|---|---|
| 正文 1 / 注释 1 | 进入知识库后，文件树侧栏替换主导航，编辑区铺满工作区；返回恢复先前页面。知识库侧栏可进入设置。 | 完整主壳与真实知识库包：建文件夹/文档、保存、重命名、目录跳转、返回保留草稿、srcdoc 重开、390px 抽屉、焦点循环/Escape、大字号及深色。 |
| 正文 2 | AI 顾问、知识库、技能树为独立 `.mindplugin` 包。安装实际下载并校验 SHA-256、保存到 IndexedDB、激活运行时；卸载释放脚本/监听/计时器并移除包，保留用户数据。 | 三个官方包安装、打开、刷新从 IDB 加载、卸载、刷新不重装、重装保留记录/SP/技能树；损坏包重装、存储失败回滚、取消、并发去重、关闭期间的延迟下载。 |
| 插件市场补充 | 名称/介绍/标签搜索、分类筛选、已安装筛选。三个内置插件共用“官方”标签，AI 顾问另有“AI”。第三方包本地导入、预览确认、运行、卸载、重装。 | 真实包下载及 IDB；搜索/标签、导入取消/确认、卸载确认、错误后的重新安装。第三方在 opaque-origin iframe 运行，只有自己的受限存储接口。 |
| 正文 3 | 设置 → 数据管理提供选择/更换目录、主数据保存状态、目录备份状态、上次成功时间、立即备份、历史版本与从目录恢复。1.2 秒合并、5 秒最长等待，保留最新及 20 份历史。 | 完整主壳修改学习记录后正常重开，读取最新正文和 77 SP；旧主数据重开不能覆盖新备份；预览及二次确认恢复后核对记录/SP。中断、回读损坏、权限撤销、迁移失败、原生提交延迟/失败均有测试。 |
| 正文 4 | 延续现有主题变量和 SVG 图标。市场提供进度、取消、空结果、错误恢复和键盘焦点；知识库使用单侧栏与窄屏抽屉。 | 实际 Chrome 渲染和操作；桌面、390px、深色、放大字号、减少动态偏好、无横向溢出。 |
| 正文 5 | 按原生 JS/esbuild 实施按需加载、独立异步任务并行、事件清理、仅初始化一次。计时保存和 SP 结算保留在主壳。 | 未安装插件的初始页面不下载/执行插件包；重复加载工作区脚本不增加全局监听、不替换运行实例；移除技能树后仍能保存记录与结算。性能数据见下表。 |

## 数据保护细节

- 每个版本独立写入，回读校验后才写入并校验独立索引；已验证索引是提交点，中断不会替换上一有效版本。
- 更换目录完成写入、校验和配置持久化后才切换，不删除旧目录。
- 主数据与备份内容不同会提示并暂停自动覆盖，等待立即备份或确认恢复。提醒调度器的 `lastTick` 仍包含在校验完整字节的备份中，但不参与数据内容差异判断，正常重开不会因此暂停自动备份。
- 知识库有未保存内容时拒绝停用/卸载，保留正文、格式、批注和媒体对象；保存后才能释放运行时。外部设置修改也经过同一保护。
- 官方身份由内置目录及摘要确定。导入包不能占用官方 ID/标签，不能访问主页面、学习记录、其他插件数据或本机目录。

## 最终性能样本

同一机器、全新临时 Chrome、未安装插件、阻断外部 HTTPS 资源。统计点为主导航就绪；资源量是 Resource Timing 的 decodedBodySize 合计，**不含 HTML 主文档**。这不是网络压缩传输量。时间是单次诊断样本，不能作为跨设备性能保证。

| 指标 | 改动前 | 最终构建 |
|---|---:|---:|
| 初始资源字节 | 18,267,525 | 991,513 |
| 主工作区脚本字节 | 12,989,258 | 614,900 |
| 课表导入启动脚本字节 | 4,832,634 | 1,287 |
| 导航就绪时间 | 876.9 ms | 333.2 ms |
| 插件包初始下载 | 内置在主脚本 | 0 |

初始资源约减少 **94.6%**，主工作区脚本约减少 **95.3%**。课表解析库及截图库延迟到功能使用时加载；官方插件安装时仍需下载其完整代码。主目录会话请求去重为一次。

对应规则：`async-parallel` 用于独立插件激活和构建任务；`bundle-conditional` 用于插件、课表解析和截图；`client-event-listeners` 在卸载时清理订阅；`advanced-init-once` 以主入口守卫防止重复初始化。没有引入 React。

原始样本：[改动前](startup-before-2026-11-10.json)、[最终构建](startup-final-2026-11-11.json)。可复测：`node web/scripts/measure-plugin-startup.mjs current`，输出到 `tmp/startup-current.json`。

## 验证记录

- `web`：`npm run build`，之后针对最终备份修复再次 `npm run build:workspace`，均成功。
- `web`：以下 23 个文件用 `node --test --test-concurrency=2` 运行，**74/74 PASS，0 失败、0 跳过**；最终日志 `tmp/plugins-directory-final-tests.log`。

```text
tests/plugin-packages.test.mjs
tests/plugin-lifecycle.test.mjs
tests/plugin-marketplace-browser.test.mjs
tests/plugin-host-browser.test.mjs
tests/plugin-function-navigation-browser.test.mjs
tests/study-record-core.test.mjs
tests/study-session-settlement.test.mjs
tests/timer-automatic-settlement.test.mjs
tests/timer-nonblocking-browser.test.mjs
tests/study-timer.test.mjs
tests/data-management.test.mjs
tests/local-directory.test.mjs
tests/local-directory-host.test.mjs
tests/local-directory-http.test.mjs
tests/local-directory-transport.test.mjs
tests/local-directory-browser.test.mjs
tests/local-directory-integrated-browser.test.mjs
tests/knowledge-host-sidebar-browser.test.mjs
tests/knowledge-host-sidebar-navigation.test.mjs
tests/knowledge-host-sidebar-protection.test.mjs
tests/runtime-late-start-browser.test.mjs
tests/workspace-navigation.test.mjs
tests/settings-content-width-browser.test.mjs
```

- Electron：`node --test desktop/tests/plugin-files.test.mjs`，1/1 PASS。
- Mobile：源文件 SHA-256 校验同步，`npm run build` 成功；最终 `www/scripts/learning-workspace-runtime.js` 与 Web 构建 SHA-256 相同。Vite 仍提示经典脚本作为 public 资源及原生入口大于 500KB，未把这些提示当作失败或隐藏。
- Mobile：`ai-advisor-native.test.mjs` 的 55 项通过；更新知识库侧栏返回入口断言后，`node --test tests/ai-web-sync.test.mjs` 3/3 PASS。
- Android：项目 JDK21/SDK 下 `gradlew.bat -p android --offline :app:compileDebugJavaWithJavac` 成功，94 个任务。验证了新目录插件和 Activity 注册的编译。
- 开发预览保持 `http://127.0.0.1:18765/`；已重启本任务启动的旧服务，建立页面会话后目录接口返回 HTTP 200、available=true。

截图：插件市场桌面/390px 深色位于本目录；知识库及目录备份截图位于 `tmp/knowledge-host-sidebar-*.png`、`tmp/local-directory-qa-*.png`。

## 仍需设备验收

Windows 文件系统读写与本机 HTTP 接口是真实测试；网页目录测试使用真实 OPFS 和持久化目录句柄，但注入了选择器返回值。**尚未手动操作 Windows 系统目录选择器，也没有 Android 设备/模拟器上的授权、重启与撤权实测。** 原生持久化延迟/失败、空间不足、写入中断使用故障注入。未生成或安装新的桌面/Android 发布包。

包格式与示例：[插件包说明](../plugin-packages.md)、[学习卡片第三方示例](../study-cards.mindplugin)。目录细节：[本地数据目录验收](../local-directory-acceptance-2026-11-10.md)。
