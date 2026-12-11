# Windows 桌面端第二期交付

## 交付与范围

用户确认：Windows 10/11 x64，同时提供安装包和免安装 ZIP。

产物在 `desktop/dist/windows-1.0.0/`：

|文件|大小（字节）|用途|
|---|---:|---|
|MindStellar-1.0.0-windows-x64-setup.exe|140861499|当前用户安装、开始菜单/桌面入口、卸载|
|MindStellar-1.0.0-windows-x64.zip|174806543|完整解压后运行，无需 Node.js|
|SHA256SUMS.txt|206|完整性校验|

采用现有 Electron 44.7.0，无框架迁移。新增固定 electron-builder 26.18.0 分发流程、NSIS 配置、Windows 图标和归档依赖检查。已有旧成品保留；本次未提交 Git、推送主项目、上传安装包或改动第一期线上站点。

## 修改与验证对应

|要求/发现|处理|证据|
|---|---|---|
|安装包和 ZIP|当前用户安装、可选目录、开始菜单和桌面入口；ZIP 含运行时|两份文件生成成功，SHA-256 复核一致|
|桌面兼容性|知识库窗口返回目录 URL 时聚焦主窗口并关闭子窗口|原生窗口回归通过|
|桌面本机网页插件不可下载|仅允许四个官方插件包及两份公开产品 JSON|本机网页安装插件、模型切换和重载通过|
|不能依赖开发机模块|声明运行依赖，并校验 ASAR 内 jose 版本|归档检查通过；独立安装目录 EXE 实测通过|
|数据安全与生命周期|保留隔离 renderer、受限 IPC、DPAPI；卸载保留数据|原生测试、安装/重装/卸载标记检查通过|
|实际页面|对安装后的 EXE 进行透明离屏渲染检查|1280×800 与 620×720 CSS 视口无横向溢出；截图已检查|

## 验证记录

- `node --test desktop/tests/*.test.mjs`：33/33 通过，日志 `tmp/windows-final-regression.log`。
- 打包依赖保护先 RED 后 GREEN：`tmp/windows-package-stage-red.log`、`tmp/windows-package-stage-green.log`。
- 安装目录 `tmp/windows-install-qa` 下的真实 EXE 回归：1/1 通过，日志 `tmp/windows-installed-native-tests.log`。覆盖 Node 不暴露、动态 eval 被 CSP 阻止、原生桥、插件安装、数据保存与重载、模拟模型请求与错误、DPAPI 不含明文密钥、独立知识库返回主窗口。
- `desktop/scripts/test-installer.ps1 -Phase install` / `reinstall` / `uninstall`：均通过。日志 `tmp/windows-install-test.log`、`tmp/windows-reinstall-test.log`、`tmp/windows-uninstall-test.log`。
- 安装后确认桌面、开始菜单快捷方式指向测试安装；Windows 卸载登记版本 1.0.0。卸载后测试 EXE 不再存在，两个应用数据目录的唯一测试标记保持不变，验证后只移除标记文件。
- 成品截图：`tmp/windows-release-1280.png`、`tmp/windows-release-620.png`。
- ZIP 目录检查：76 项，没有 qa-profiles，含 resources/app.asar。
- `npm audit --omit=dev --prefix desktop --json`：生产依赖 0 个已知漏洞；不代表构建工具依赖无漏洞。

SHA-256：

```text
8bbb858d11d4c3d67ddad5a6e487252a0658227ecd6ad905be63f9ee409a7579  MindStellar-1.0.0-windows-x64.zip
ac87574d38cce1b98f5fcfb2fa8e396271bbdb6bd7c6e2aca2b8543df4367451  MindStellar-1.0.0-windows-x64-setup.exe
```

## 发布边界

本次实际环境是 Windows 10 build 19045 x64；Windows 11 为目标兼容平台，未另行真机验证。没有执行全新虚拟机、低磁盘、断电、全部主题字号及真实付费 AI 账号测试。覆盖重装验证为同版本重装，不等同跨版本数据迁移验收。

安装包未签名，没有配置发布者证书。当前支持手动安装更新，未启用自动更新。卸载默认保留用户数据；用户仍应在升级或迁移前导出备份。网页与桌面学习记录不自动同步。ChatGPT 套餐授权与真实服务商能力沿用现有实现，本次未声明真实账户验收通过。

构建及使用见 `desktop/README.md`。依据：[Electron Windows 支持](https://www.electronjs.org/docs/latest/breaking-changes)、[NSIS 安装与数据保留选项](https://www.electron.build/docs/nsis/)。
