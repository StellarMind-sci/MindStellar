# 网页端启动与自然风 1.4.0 验收

正式域名为 https://mindstellar.pages.dev/ ，Cloudflare Pages 部署编号为 97d72023。公开目录共 464 个文件。本次变更 16 个，移除 8 个插画风资源。正式首页和全部变更文件共 17 个 HTTP 响应与候选包 SHA-256 一致，详见 release.json。

1. Chrome 使用新浏览器上下文，延迟页面脚本 1.15 秒，在 requestAnimationFrame 中记录启动框架、标题、实际活动页、旧顶栏，并截取冷启动画面。旧版为报告默认页短暂显示时间表。正式版的三个配置分别显示学习钟（全新配置，1440 像素）、时间表（已保存，390 像素）、报告（已保存，1082 像素）。详情在 production-cold-start.json 和 previous-cold-start.json。
2. 候选包的桌面和窄屏矩阵包含学习钟、时间表、报告、事务、作息、提醒、三个官方插件、九个设置分区、抽屉和弹窗等 50 个页面状态。各项无横向溢出，未捕获浏览器脚本异常，详见 ui-matrix.json。正式站使用合成学习记录验证编辑、确认保存、Esc 取消和刷新后读回，包含 1440 与 390 像素视口。另在本地用例验证保存失败时保留输入、允许重试。旧版的编辑卡死在本次隔离 Chrome 中未稳定复现。
3. 核对网页主题市场升级、已移除风格的配置回退、保留配色与显式背景、禁用插件后的清理；另实测旧数据迁移、下载备份、存储失败恢复、异常数据保护和并发写入保护。

在仓库根目录运行以下命令可复测主要回归。浏览器测试使用独立的 Chrome 配置。

```powershell
node --test web/tests/startup-and-session-editor-browser.test.mjs web/tests/legacy-recovery-browser.test.mjs
node --test web/tests/theme-appearance.test.mjs web/tests/theme-environment-browser.test.mjs web/tests/theme-upgrade-browser.test.mjs web/tests/theme-nature-growth-browser.test.mjs
node --test web/tests/page-settings-runtime.test.mjs web/tests/timetable-workspace.test.mjs web/tests/data-management.test.mjs
```
