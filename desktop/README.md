# 知星 Windows 桌面版

面向 Windows 10/11 x64，沿用现有 Electron 44.7.0 与知星网页界面。应用内置运行时，无需用户安装 Node.js。

## 使用

成品位于 `dist/windows-1.0.0/`：

- `MindStellar-1.0.0-windows-x64-setup.exe`：当前用户安装，可选择安装位置，创建开始菜单与桌面入口。
- `MindStellar-1.0.0-windows-x64.zip`：完整解压后运行 `MindStellar.exe`，不要单独移动 EXE。
- `SHA256SUMS.txt`：分发文件 SHA-256。
- `使用说明.txt`、`release.json`：使用说明、版本和打包资源报告。

数据保存在当前 Windows 用户的应用数据目录，卸载默认保留。登录同一知星账号后，网页和桌面版可同步支持的学习记录及官方插件状态。完整资料可通过“设置 → 数据管理”导出、导入。免安装版也使用当前用户的数据目录。

本版使用手动更新：先导出备份，关闭程序，再安装新版；没有启用自动下载/安装更新。尚未配置代码签名证书；校验和用于核对文件完整性，不替代可信发布者签名。真实 AI 账号登录、订阅资格、计费和服务商可用性需用户自行验证，本次使用隔离模拟服务验证调用与加密存储。

## 开发与构建

```powershell
npm ci --prefix web
npm ci --prefix desktop
npm run build --prefix web
npm test --prefix desktop
npm run dist:windows --prefix desktop
```

设置 `MINDSTELLAR_PACKAGE_OUTPUT_DIR` 可将安装包、ZIP 和校验文件写入指定目录。分发前先生成当前版本的知星 Browser ZIP，桌面版会从该 ZIP 提取可供浏览器直接加载的扩展目录，并附带独立的 Windows 心流监测程序。

分发使用固定 electron-builder 26.18.0、NSIS 安装器与 ZIP。`scripts/distribute-windows.mjs` 复用运行资源白名单，只复制运行依赖，并在打包后检查 ASAR 内的 `jose`；不会上传或公开发布文件。旧 `npm run build` 保留原有运行目录打包流程。

`打开知星.cmd` 优先启动本期构建。既有旧成品保留，不视为本次交付。

## 验证

源码回归：`node --test desktop/tests/*.test.mjs`。

成品回归设置 `MINDSTELLAR_PACKAGED_QA=1`、`MINDSTELLAR_PACKAGED_DIR=<解压或安装目录>` 后运行 `node --test desktop/tests/native-window.test.mjs`。测试使用专用资料目录和隐藏窗口，覆盖原生 IPC、凭据加密、插件安装、知识库返回、保存与重载及宽/窄窗口渲染。

安装生命周期检查：`scripts/test-installer.ps1 -Phase install|reinstall|uninstall`，限定仓库 `tmp/windows-install-qa`，拒绝替换其他位置的已有安装。实际测试结果见仓库 `docs/windows-desktop-release-2026-11-13.md`。

选型依据：[Electron Windows 支持](https://www.electronjs.org/docs/latest/breaking-changes)、[electron-builder NSIS 配置](https://www.electron.build/docs/nsis/)。
