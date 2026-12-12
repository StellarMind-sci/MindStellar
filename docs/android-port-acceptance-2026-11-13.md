# Android 第三期：手机端适配与交付

用户需求：移植到 Android，并按手机应用的操作习惯调整界面与交互。用户选择复用现有原生能力，授权直接实施，保留知星风格和既有功能。

## 交付

- 安装包：`mobile/dist/android-1.1.0/MindStellar-1.1.0-android-debug.apk`。
- 校验文件：同目录 `SHA256SUMS.txt`。
- APK 大小 52,175,877 字节（约 49.76 MiB），包含 arm64-v8a、armeabi-v7a、x86、x86_64 原生库。
- SHA-256：`6fd7e10be70cb81b2d6771e90d4de02b53f86578b0bf3aa27b893ba2916f7463`。
- 包名 `com.mindstellar.study`，版本 `1.1.0`，versionCode `2`。
- 最低 Android 7.0 / API 24，编译和目标 API 36；最低版本声明不代表已在该版本真机验收。
- 本次为可安装测试版，Android Debug 签名，非应用商店正式发行包。正式发行需产品持有的长期签名及真机兼容性验收；不同签名的旧安装不能直接覆盖，不应为此删除用户数据。

## 需求对应与结果

原需求无编号，以下序号用于验收追踪。

| 编号 | 需求位置 | 实现结果 | 验证 |
| --- | --- | --- | --- |
| A1 | 手机主界面 | 学习、课表、功能、设置四项底部导航；顶部标题、返回和搜索；功能与设置采用手机列表；保持现有配色、SVG 图标与主题 | 浏览器触摸导航、各页面入口、Android APK 截图 |
| A2 | 学习页与课表 | 计时器优先展示；课表默认日程卡片，支持日切换及周视图；表单、编辑面板适配窄屏 | 新建计划、创建课程、无效时间提示、编辑保存与刷新保留 |
| A3 | 其他功能与插件 | AI 对话、知识库、报告、作息、事务、提醒及设置适配手机宽度；内置四个离线插件 | 实际安装插件、打开 AI 和知识库；页面溢出检查；APK 内离线资源核对 |
| A4 | 系统交互 | 返回先关闭键盘/面板，再退回功能或设置列表；底部导航避让键盘；安全区适配；系统栏随深浅主题切换 | 真实 Android IME、系统返回键、编辑抽屉、设置返回、深色截图 |
| A5 | 文件导出 | 课表、知识库、备份等通过原生缓存与 Android 系统分享；保留取消与失败反馈，不将打开分享面板当作已保存 | 浏览器导出内容、故障恢复；APK 系统分享面板与缓存文件字节 |
| A6 | 数据保留 | SQLite 保存移动端课表计划及任务；修复显式事务内部重复开启事务的问题；后台落盘、备份与恢复延续已有实现 | SQLite 原生启动、任务保存后强制停止/冷启动、覆盖安装保留；事务回归 |
| A7 | 应用交付 | 中文应用名、Android 自适应图标与启动页；可复现离线构建；APK 签名与校验文件 | Gradle 构建、apksigner、manifest、逐字节资源校验 |

## 验证命令与证据

最终结果：**106/106 自动化回归通过，0 failed/cancelled/skipped；11/11 Android 原生流程通过；Gradle 构建与 APK 签名验证成功。**

同机并行测试曾出现 1 次 Windows 测试浏览器终止超时（105/106，功能断言未报错），完整记录保留在 `parallel-cleanup-timeout.txt`。随后顺序运行完整测试，106/106、退出码 0，耗时 185.74 秒；最终日志为 `tests.txt`。原生脚本已等待知识库初始化及前台页面切换完成后再截图和断言。

```powershell
& mobile/scripts/build-android.ps1
npm.cmd test --prefix mobile
# Windows 同时运行模拟器时，可降低浏览器清理的并发负担：
node --test --test-concurrency=1 mobile/tests/*.test.mjs
& mobile/.toolchain/android-sdk/platform-tools/adb.exe -s emulator-5556 install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk
node mobile/scripts/verify-android-app.mjs emulator-5556
```

`verify-android-app.mjs` 只允许显式选择专用模拟器；会写入 QA 任务，不能用于用户日常设备。

- 浏览器验证覆盖 360、390、600、840 CSS px；深色、20px 字号、触控目标、键盘模拟、表单错误、刷新保留及分享失败反馈。
- Android 15 / API 35 x86_64 专用模拟器，WebView 124；截图和原生结果位于 `docs/qa/android-port-2026-11-13/`。
- `apk-signature.txt`、`apk-manifest.txt`、`artifact-check.json` 保存最终交付包的签名、平台信息与资源一致性证据。
- 原生验收结果以同目录 `native-results.json` 为准；失败截图/日志保留用于排查，不作为通过证据。
- 390 个离线文件与 `mobile/www` 逐字节一致，4 个官方插件包均已包含；APK 不含 `.jks`、`.keystore` 或 `.env` 文件。

界面截图：[学习](qa/android-port-2026-11-13/native-learning.png)、[知识库](qa/android-port-2026-11-13/native-knowledge.png)、[设置](qa/android-port-2026-11-13/native-settings.png)、[键盘](qa/android-port-2026-11-13/native-keyboard.png)、[系统分享](qa/android-port-2026-11-13/native-share-sheet.png)、[深色主题](qa/android-port-2026-11-13/native-dark.png)。

## 已修复的验收缺陷

1. 页面状态属性被点击委托误认成导航按钮：导航选择器限定到实际按钮。
2. SQLite 显式事务里逐条执行再次开事务：内部语句关闭自动事务，并加入真实调用回归。
3. Capacitor 将 `public/plugins` 当作 Cordova 资源目录：官方 JSON 插件迁移到 Android 专用 `mindstellar-plugins`，同步目录与 APK 文件分别校验。

## 验证边界

未连接实体 Android 手机，尚未验证厂商后台限制、电池管理、各厂商文件管理器和通知投递差异。未调用真实付费 AI 账户作端到端验证。模拟器的覆盖安装测试为同版本同签名重装；不冒充历史已发布版本的完整升级迁移验收。本次没有上架应用商店，也没有生成正式发行签名。
