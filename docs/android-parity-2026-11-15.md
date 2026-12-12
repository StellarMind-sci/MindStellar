# Android 功能同步验收（2026-11-15）

对应用户第 1 项。当前 Android 与 Windows 都使用学习工作区模块，但 Android 保留独立快照、SQLite、底部导航、触屏布局及原生分享适配。Windows 的 package-stage 打包当前 web，Android 的 --mobile 构建只读取 mobile/src；不能用复制整个 web 覆盖移动适配。

| 要求 | 实现 | 验证 |
|---|---|---|
| 设置搜索 | 手机设置首页入口，复用产品中心索引，结果打开实际设置并定位 | 深色与心流关键词、进入对应页面，320/390 宽度行为测试 |
| 心流名单 | 首页直接入口，白/黑/灰名单编辑使用现有保存路径 | 新增域名、改黑名单、刷新重开仍存在；Android 暂不支持跨应用监测，界面明确说明 |
| 帮助 | 首页直接打开教程，按已安装插件展示帮助 | 实际展开与手机截图 |
| 反馈 | 描述、标签、附件校验及现有投递协议 | 未配置在线服务时保留内容、显示未发送、生成邮件入口；未发送真实反馈 |
| 关于 | 版本 1.1.1、项目链接与原生系统分享 | 320 深/浅色，滚动至底部，版本与 APK 元数据一致 |
| 平台操作 | 外接键盘快捷键独立折叠，保留底部导航与系统返回 | 系统返回行为测试，外接键盘不作为触屏必要入口 |
| 独立知识库导出 | 构建时同步 mobile/src/modules 到 public/modules，保持原生导出适配 | 实际导出断言、模块一致性守卫 |
| 后续同步防遗漏 | shared-module-parity 测试检查新增通用模块缺失；web-account 两模块明确排除 | 结合入口行为测试，不以源码文本存在冒充功能完成 |

## 允许的平台差异

mobile-shell 与样式、timetable 移动编辑/展示/分享、knowledge-workspace/backup 原生导出、mobile-file-export、native-bridge、SQLite、系统返回均保留。product-center 复用共享实现后增加 Android 版本/外接键盘文案/Capacitor 分享；运行时接入 mobile-shell。此次没有引入网站账户模块或账户入口。新版通用入口可用不代表 Android 具备 Windows 的跨应用心流监测。

## 构建和证据

- `npm --prefix mobile run cap:sync`，随后项目私有 JDK21/SDK + Gradle8.14.3 `assembleDebug --offline --no-daemon`：成功。
- 新缓存：E 盘 mobile/.toolchain/gradle-user、android-user 及项目 tmp；仅从既有 C 盘 Gradle 安装与依赖缓存读取，不复制大型缓存。
- APK：`mobile/android/app/build/outputs/apk/debug/app-debug.apk`，versionName 1.1.1 / versionCode 3，Android Debug 签名校验通过。
- 可分发副本：`mobile/dist/android-1.1.1/MindStellar-1.1.1-android-debug.apk`，SHA256 与上述验收 APK 相同；同目录提供 `SHA256SUMS.txt`。
- SHA256：`E8C190BB47E6961A846EB91F8F9DCA9800B61A1078E16A7D7F47C3D386A7D421`。
- APK 中 397 个 www 文件与本次构建逐字节一致，零不一致。
- 截图：`tmp/android-parity-*-320.png`、`tmp/android-parity-*-390.png`；构建日志 `tmp/android-parity-build-final.log`。
- 首轮并发回归出现同步复制竞态和浏览器进程检查超时；顺序复验通过。知识库导出测试原先只等静态 HTML，已改为等待 knowledgeWorkspace 后保留真实导出断言，单项通过。网页知识库同步单项复验通过。
- 完整顺序回归：109/109 通过，日志 `tmp/android-parity-final-tests.log`。专用模拟器从已有 1.1.0 使用 `adb install -r` 升级到 1.1.1 成功；Android 15 专用模拟器（412×915 CSS 像素）本次 APK 12 项原生检查通过：SQLite 离线启动、知识库、软键盘、返回顺序、冷启动保存、设置搜索/心流/帮助/反馈/关于、真实产品及 JSON 分享选择器、深色系统栏、覆盖重装数据保留。原生证据：`mobile/qa/android-parity-2026-11-15/native-results.json`、同目录截图；首次模拟器 System UI 启动无响应已恢复并重跑通过，failure 文件仅保留首次诊断。

构建目录迁移后发现新生成调试密钥会阻止覆盖安装，已将原有本机调试密钥保留到 E 盘私有工具链，确保签名连续；不得随意删除该密钥。

未提交或推送。浏览器数据与专用模拟器 QA 数据独立，不修改用户实际学习数据。
