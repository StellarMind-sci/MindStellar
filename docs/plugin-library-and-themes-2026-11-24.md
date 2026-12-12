# 我的插件、网页登录与主题验收

## 正式站更新

2026-11-24 已向 `mindstellar` 项目的 `main` 分支发布现代简约风、引导预览、我的插件和登录恢复。Cloudflare 返回生产部署成功。发布包包含 442 个文件，本次更新 54 个，复用上个正式版的 388 个文件。主题扩展已更新到 1.1.6。[正式站](https://mindstellar.pages.dev/) · [本次部署](https://fce20f6c.mindstellar.pages.dev/) · [发布清单](../tmp/modern-production/manifest.json)

1. 新用户默认使用现代简约风。风格独立于配色，已有外观配置升级后保留。未安装外观扩展时也能从基础外观切换现代与原版。
2. 引导主题页展示 7 个基础主题和 4 个扩展配色的学习钟实拍图，每款含浅色与深色。可放大单张，也可进入当前实际主界面，查看自定义字体、配色和背景后返回引导。
3. 步骤栏在 1082 像素和 910 像素宽视口中分别占 176 和约 155 像素，手机使用横向步骤导航。390 像素宽下已核对页面无水平溢出。

正式域名的首页和 54 个变更资源均与发布包 SHA-256 一致。在全新 Chrome 配置打开正式站，完成放大截图、查看真实学习钟并返回、安装 1.1.6 外观扩展、切换深浅模式，以及选择雾粉玫瑰后刷新恢复。[线上核验数据](../tmp/modern-production/production-check.json) · [桌面引导](../tmp/modern-production/production-onboarding.png) · [手机宽度引导](../tmp/modern-production/production-mobile.png) · [现代简约学习钟](../tmp/modern-production/production-modern-clock.png)

## ① 同账号跨设备使用插件

Web 的「设置 → 插件 → 我的插件」和「课表导入 → 安装知星 Browser」共用账号清单。账号只保存插件标识、名称、类型、默认启用和自动恢复偏好。已在本机使用的插件可以主动加入当前账号。登录后的新安装、导入和扩展下载入口会显示加入账号的操作。

| 项目 | 实际操作与结果 |
| --- | --- |
| 同账号的两台设备 | 使用两个独立浏览器配置、真实 SDK 和本地共享 HTTP 测试服务。在 Chrome 加入官方技能树、第三方插件、知星 Browser，在 Edge 登录同一账号后看见三项。自动恢复默认关闭。 |
| 官方插件 | 在 Edge 点击「恢复到此设备」，实际从应用下载技能树包并写入 IndexedDB。默认停用的包安装后保持停用。自动恢复仅处理用户开启该偏好后的兼容官方包。 |
| 第三方插件 | 新设备显示重新导入入口。只能从用户选中的原文件安装，清单不包含代码。重选文件时核对插件标识。本机初装遵循默认启用偏好，更新保留已有本机启用状态。 |
| 知星 Browser | 已加入账号的浏览器扩展在另一浏览器显示待安装或授权。「下载并加入我的插件」不会标记为已连接。单独加载实际 2.0.3 包的 Chrome for Testing 收到握手，未加载扩展的 Edge 保持未确认，两处打开安装向导状态相同。 |
| 账号隔离 | 同一 Edge 配置退出 A 后登录 B，B 的清单为空，本机技能树包仍在。Chrome 中 A 的三条记录仍可见。[A 恢复前](../tmp/current-plugin-acceptance/edge-account-a-before-restore.png) · [A 恢复后](../tmp/current-plugin-acceptance/edge-account-a-restored.png) · [同设备换 B](../tmp/current-plugin-acceptance/edge-account-b.png) |
| 数据库权限 | 在隔离的 PostgreSQL 引擎执行实际迁移和已有账号会话判断函数。验证同一用户两份有效会话共享记录，另一用户无法读写，匿名角色无权访问，错误会话看不到记录。重复加入保留原偏好。 |
| 原生账号覆盖 | Windows 客户端和 Android App 当前使用各自的本机插件管理。网页 SDK 的账号同步适用于支持网页登录的环境。 |
| Android 原生文件入口 | 在专用 Android 35 只读模拟器覆盖安装本次调试 APK，签名兼容。在课表页打开系统 DocumentsUI，选择 Downloads 中的测试 JSON，知星预览显示周二第 1–2 节、第 1、2 周和 QA101。核对预览后退出，前后课表相同。市场有四个官方应用内插件，未出现桌面扩展安装提示。实体手机本次未连接。[原生记录](../tmp/current-plugin-acceptance/android-device/native-results.json) · [课表预览](../tmp/current-plugin-acceptance/android-device/native-file-preview.png) · [安卓插件市场](../tmp/current-plugin-acceptance/android-device/native-marketplace.png) |

后端迁移已按本轮授权部署到正式项目 `kizoeudcpkfwyjtgicfn`，实际版本为 [20261124133258_account_plugin_library.sql](../supabase/migrations/20261124133258_account_plugin_library.sql)。两张新增表、RLS、列级更新权限与迁移历史均已在生产回读验证；原 `20261124051754` 文件仅重命名对齐发布编号，SQL 内容未变，勿重复应用。未读取生产用户的清单或会话内容。详见[生产迁移记录](account-plugin-library-production-2026-11-24.md)。

## ② 重启后恢复登录

真实 Chrome 和 Edge 普通窗口均复现旧问题并验证修复。覆盖整个浏览器进程退出、同网址重开、过期令牌续期、网络恢复、主动退出、两个标签保有不同账号，以及服务端拒绝失效会话。旧版若有多条有效历史记录且从未保存选择，须在本机列表选择一次。详见[验收矩阵及复现命令](web-account-persistence-2026-11-24-acceptance.md)。

## 两条视觉标注

1. 个人资料和报告共用随主题变化的五档热力图色阶。已验证雾粉玫瑰、潮汐蓝、亮暗模式及 390/1280 像素布局。[个人资料截图](../tmp/visual-theme-feedback-20261124/profile-heatmap-light-390.png) · [报告截图](../tmp/visual-theme-feedback-20261124/report-heatmap-dark-1280.png)
2. 主题包 1.1.5 内嵌两幅原创风景画。目标、任务卡的正文在画幅下方，计时盘使用实底。已检查完整网页保存主题后的效果、重开、窄屏、断网解码及旧主题升级。[完整应用截图](../tmp/current-plugin-acceptance/clock-full-app.png) · [主题包检查](../tmp/visual-theme-feedback-20261124/package-check.json)

## 复现

在项目根目录运行。浏览器组使用独立配置和测试账号。PostgreSQL 用例在内存数据库中运行。

```powershell
node web/scripts/build-plugins.mjs --only=theme-appearance
node web/scripts/build-workspace.mjs
node web/scripts/build-imports.mjs
node --test web/tests/account-plugin-library.test.mjs web/tests/plugin-account-restore.test.mjs web/tests/plugin-lifecycle.test.mjs
node --test --test-concurrency=1 web/tests/account-plugin-integration-browser.test.mjs web/tests/plugin-account-market-browser.test.mjs web/tests/plugin-marketplace-browser.test.mjs web/tests/theme-plugin-host-browser.test.mjs
node --test web/tests/account-persistence-browser.test.mjs
node --test --test-concurrency=1 web/tests/visual-theme-feedback-browser.test.mjs web/tests/theme-style-split-browser.test.mjs web/tests/theme-upgrade-browser.test.mjs
npm.cmd install --prefix tmp/plugin-library-db-qa --no-audit --no-fund --ignore-scripts @electric-sql/pglite@0.6.0
node supabase/tests/account-plugin-library.mjs
```
