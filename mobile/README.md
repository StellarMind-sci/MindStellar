# MindStellar Android

知星 Android 应用，基于 Capacitor 8、原生 SQLite 与独立移动端界面。应用显示名为 **知星 MindStellar**，包名为 `com.mindstellar.study`，版本 **1.1.0 / versionCode 2**，最低 Android 7.0（API 24），目标 API 36。核心学习功能离线运行；AI 等联网能力需要相应服务。

第三期提供学习、课表、功能、设置四个底部入口，手机日程课表、触控编辑、系统返回、键盘避让、安全区和系统分享。交付与验收见 [Android 第三期记录](../docs/android-port-acceptance-2026-11-13.md)。

## 项目结构

- `src/index.html`：原始 HTML 的移动端副本；根目录的 `../知星MindStellar-v2-streak.html` 保持不变，可随时回退。
- `src/main.mjs`：Vite 入口，把本地 `html2canvas` 和原生桥接加载进页面。
- `src/native-bridge.mjs`：Capacitor 原生桥接；负责 SQLite、文件备份、分享和应用生命周期落盘。
- `src/state-codec.mjs`：旧页面状态与 SQLite 行之间的编解码，补齐 `id`、`createdAt`、`updatedAt`。
- `src/sqlite-repository.mjs`：SQLite schema、事务、串行立即保存和删除同步。
- `src/backup-policy.mjs` / `src/backup-service.mjs`：备份格式校验、每日备份、导出分享、导入前保护。
- `android/`：Capacitor 生成的 Android 原生工程。
- `www/`：Vite 生成的离线 Web 产物，不应手工编辑。
- `tests/`：Node 内置测试，覆盖数据编解码、SQLite repository、备份和移动端契约。

## 开发和打包

在 PowerShell 中执行：

```powershell
cd E:\Projects\知星MindStellar\mobile
npm ci --prefix ../web
npm install
npm test
npm run build
npm run cap:sync
```

`npm run build` 的预构建使用共享 Web 构建工具，读取 `mobile/src/modules`，重建移动端课表脚本、插件包和工作区脚本到 `mobile/public`，再由 Vite 打包。需要先安装 `web` 的锁定构建依赖；不会将较新的 Web 页面或模块全量覆盖到移动端。显式同步源码仍使用带源哈希检查的 `scripts/sync-web-source.ps1`。Android 的官方离线插件位于 `mindstellar-plugins/`；不得放入 Capacitor 保留的 `plugins/`，否则会被清除或作为 Cordova JavaScript 注入。

用 Android Studio 打开 `mobile/android`，安装并选择 JDK 21，确保 SDK Platform 36 和 Build Tools 35/36 已安装，然后运行 `app` 的 debug 变体。

命令行 debug APK：

```powershell
npm run android:debug
```

如果使用项目内 `.toolchain` 的 JDK 21 和 Android SDK：

```powershell
.\scripts\build-android.ps1
```

首次使用前，需要你在自己的环境中阅读并接受 Google Android SDK license，再安装至少以下包：

```powershell
sdkmanager.bat --sdk_root="$env:ANDROID_SDK_ROOT" --licenses
sdkmanager.bat --sdk_root="$env:ANDROID_SDK_ROOT" "platform-tools" "platforms;android-36" "build-tools;35.0.0"
```

预期 debug APK：

`mobile/android/app/build/outputs/apk/debug/app-debug.apk`

release 构建可执行 `npx cap build android`；未配置签名时请使用 Android Studio 的签名配置生成可发布 APK。

## 数据保存和恢复

Android 原生环境使用 SQLite 数据库 `mindstellar`。核心数据放在 `entities` 表，每条记录有集合名、稳定 `id`、`createdAt`、`updatedAt` 和 JSON 载荷；应用级设置和少量状态放在 `app_meta` 表。新增、修改、删除都会进入串行事务队列，页面退到后台或应用失活时还会再次 flush。

首次启动时，若 SQLite 为空，会读取旧页面的 `studyCockpitData_v2` 作为一次性迁移输入，写入 SQLite；之后 SQLite 才是 Android 端的主数据源。原始 HTML 和根目录 JSON 备份不被覆盖。

应用启动会检查并生成当天最多一份私有本地备份：

`backups/mindstellar-YYYY-MM-DD-daily.json`

设置 → 数据管理提供完整 JSON 导出和恢复。PNG、文字、JSON 导出通过缓存文件交给 Android 系统分享面板；需在目标应用确认保存，应用不把“打开分享面板”当作磁盘保存完成。恢复先校验、预览、二次确认，并写入 WebView 本地恢复前保护副本，再等待 SQLite 替换事务完成；保护副本可从数据管理导出。此保护副本不是原生每日磁盘备份，清除应用数据会将其移除。

学习日志分享、作息编辑、AI 批注与数据恢复弹窗支持 Android 返回键先关闭弹窗；正在写入数据、拒绝取消的弹窗会阻止返回，不直接跳页。

## 当前验证记录

当前功能同步与 1.1.1 构建见 [2026-11-15 Android 同步验收](../docs/android-parity-2026-11-15.md)；此前基础移动适配记录见 [2026-11-13 第三期验收](../docs/android-port-acceptance-2026-11-13.md)。下列 10 月记录仅保留历史背景。

2026-10-09 个人端多连接重制：新鲜 `npm test` 96/96，0 failed/cancelled/skipped、exit 0；Vite 构建与 `npx --no-install cap copy android` 成功。46 份共享模块已同步，脚本、厂商素材及已复制的 Android 构建文件逐字节检查一致，知识库返回 `index.html`。完整证据与运行入口见 [阶段验证](../docs/ai-personal-acceptance.md)。

Android 保留既有原生 API/本地模型及 Keystore 路径，未实现订阅 OAuth，不复用桌面令牌。本轮未改运行时 Java、未生成 APK 或作实体设备验收；测试专用 JShell 使用隔离内存持久化，避免并发污染本机交互历史。Windows 本机网页后端仅监听本机，不供 Android 访问。共享源码和测试通过不等于 Android 成品或真实账号验收。

2026-10-08 历史直接连接阶段：96/96，45 份共享模块。该阶段成品已被用户拒收，历史测试不作为当前验收。下文 2026-10-06 结果也为历史。

2026-10-06 历史验证：

- `npm test --prefix mobile`：39/39 通过。
- `npm run build --prefix mobile`：通过，产物写入 `www`，未依赖 Google Fonts 或 CDN html2canvas。经典脚本来自 `public/scripts`，作为离线静态资源复制。
- 已通过源文件 SHA-256 校验同步网页入口、31 个模块、6 个脚本。
- 本轮未执行 Capacitor 资源同步、APK 编译、设备安装或发布；系统分享和 SQLite 的真实 Android 设备行为仍需真机验收。
