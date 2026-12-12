# 正文3 本地数据目录验收

设置 → 数据管理提供选择/更换目录、当前目录、主数据保存状态、目录备份状态、上次成功时间、立即备份/重试、历史版本，以及从其他目录恢复。保留原有手工导出/导入和浏览器每日 7 份副本。

## 保存与恢复

- `initializeDataManagement(api)` 自行初始化目录服务。监听 `mindstellar-state-changed`，忽略 `detail.kind === 'timer-checkpoint'`；正常状态变化采用 1.2 秒合并、5 秒最长等待，无每秒写入。切换后台只提前提交已有待保存修改。
- 每次写入独立 `mindstellar-revision-*.json`，回读 SHA-256 和完整备份格式验证后，发布独立 `mindstellar-index-*.json` 并再次回读校验。索引即提交点；中断或损坏文件不会取代上一有效版本。
- 最新状态和 20 份已验证历史独立保留；成功提交后才清理旧的已验证应用文件。损坏文件和未知文件保留。服务只缓存历史元数据，避免每次修改重复读取所有历史大文件。
- 更换目录先完成新目录写入、验证及配置持久化，再切换当前目录；不删除旧目录。
- 打开应用时只读取目录备份，不覆盖应用状态。当前数据与备份不同会明确提示，并暂停自动写入，直到明确立即备份或确认恢复；后续初始化事件也不能把旧主数据发布为最新备份。恢复先校验/预览，再二次确认，复用 `restoreBackup` 的保护副本和事务式 `api.replace`。
- 权限失效、空间不足、目录不可访问显示中文恢复指引；失败保留主数据和上次有效备份。
- 最终整合补充：比较数据内容时忽略提醒调度器的 `reminders.lastTick`，避免正常重开被误判为备份冲突；完整版本文件仍保留此字段并做逐字节摘要校验。修改学习记录后正常重开、继续自动备份、再恢复旧主数据的流程已通过真实主壳验证。

## 平台接口

| 平台 | 接入 |
|---|---|
| 浏览器 | File System Access 目录句柄，IndexedDB 持久保存；重开后权限未授予时提示重试授权 |
| Windows Electron | 系统 `showOpenDialog`，仅可信主窗口 frame 可调用目录 IPC |
| Windows 本机网页 | 复用现有 native-shell 目录选择器；已认证本机 HTTP session + Origin/CSRF + 32 MB JSON 边界，无模型/账号调用 |
| Android | `ACTION_OPEN_DOCUMENT_TREE`，持久 URI 授权，DocumentsContract 读写；不申请全盘文件权限 |

统一 native bridge 为 `__mindstellarDirectory.request({action,payload})`，动作仅 `status/choose/use/list/read/write/remove`。路径由系统选择器授予的 opaque id 解析，调用方不能提交任意绝对路径；文件名只接受应用生成的版本/索引名称。Desktop 插件包读取另有 `__mindstellarPluginFiles.read(id)`，仅三个官方 id、32 MB、可信主 frame，并返回原文本供主壳摘要校验。

## 实际验证

- `node --test web/tests/local-directory.test.mjs web/tests/local-directory-host.test.mjs web/tests/local-directory-http.test.mjs desktop/tests/plugin-files.test.mjs`：14/14 PASS，覆盖中断、损坏回读、权限撤销、迁移失败、最大等待、最新与历史保留、记录与 SP 恢复、清空主数据后重开不覆盖目录；Windows 真实临时目录读写、配置重开、HTTP 授权/CSRF/越界/超限；Electron IPC 信任边界。
- `node --test web/tests/data-management.test.mjs`：14/14 PASS，原导出、预览、二次确认、保护副本、事务失败、每日归档及实际 Chrome 界面回归。
- `node --test web/tests/local-directory-browser.test.mjs`：实际 Chrome OPFS 读写、实际 IndexedDB `FileSystemDirectoryHandle` 持久化、重新加载目录服务、计时事件不写盘、最新记录/SP 自动备份、清空主数据后预览与确认恢复。选择器在测试中注入真实 OPFS handle；未冒称手工操作系统选择器。
- Chrome 截图：`tmp/local-directory-qa-desktop.png`、`tmp/local-directory-qa-narrow.png`；390 px、125% 字号、正式深色主题变量、减少动态偏好，无横向溢出。
- Android 使用项目既有 JDK21/SDK，离线 `:app:compileDebugJavaWithJavac` BUILD SUCCESSFUL，94 tasks（1 executed / 93 up-to-date）。编译包含新增插件和 MainActivity 注册。

## 验证边界

整合补充：`local-directory-transport.test.mjs` 2/2 PASS，首次目录发现与读写共享会话，CSRF 仅刷新重试一次。`local-directory-integrated-browser.test.mjs` 使用实际完整 HTML 主壳、本机服务和真实临时目录，内存构建载入当前主运行时；验证无已安装插件仍可保存最新记录/SP、较旧 localStorage 重开不替换最新备份、预览及二次确认恢复、计时事件分类、首次目录 session GET 为 1 次。延迟和失败存储 fixture 另验证主壳 native 事务分支只在保存成功后更新备份，不是设备 SQLite 实测。

没有启动真实 Windows 系统目录选择器，没有 Android 设备/模拟器授权、重启或撤销权限实测。Android 为真实 Java 编译证据，Windows 文件/HTTP 为真实文件系统测试证据；权限撤销、空间不足、写入中断使用故障注入。网页/mobile 打包和主壳完整集成由总任务统一执行。

2026-11-11 最终整合结果见 [逐项验收](qa/2026-11-11-plugins-directory-performance.md)：相关 Web 测试 74/74、移动端同步测试 3/3、Web/mobile 构建成功；最新 Android 离线编译为 94 个任务全部 up-to-date。
