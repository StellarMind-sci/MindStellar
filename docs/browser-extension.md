# 知星 Browser 2.4.2

## 侧栏和账号

解压 [Chrome / Edge 扩展](../web/downloads/mindstellar-browser-2.4.2.zip)，在扩展管理页开启开发者模式，加载包含 `manifest.json` 的目录。升级解压版时更新原目录，再在扩展管理页点击重新加载。「设置 → 插件」中的知星 Browser 卡片显示浏览器报告的已加载版本。点击工具栏图标即可打开随包分发的工作区，关闭知星网页或正式站点不可达时仍能打开。

正式网页版与同一浏览器配置中的侧栏共用账号选择。网页版登录后，可关闭网页，在侧栏继续使用。侧栏的账号入口也支持登录、切换和退出。会话凭据由正式站点的账号 SDK 管理。设备按账号分别缓存学习数据，离线编辑会在恢复连接后重试同步。

侧栏使用与网页版相同的账号表单。后台账号服务负责与正式站点交换学习记录，关闭最后一个知星标签后仍可同步。在侧栏选择 GitHub 登录会直接启动授权，完成后返回发起处。兼容的官方插件按账号清单恢复，安装、启停和移除会同步；网页授权与本机监测授权由当前设备管理。

任务、课表、专注记录、知识库正文和支持的附件按账号同步。文件分片齐全、通过校验后才显示。设备文件句柄、本机目录、现场监测授权保存在设备上。访客资料使用独立存储。

## 心流专注

在「专注计时 → 心流」进入「心流专注」官方插件卡片。安装、更新、停用与卸载均在知星内完成。Windows 客户端按需启动内置跨应用监测，知星 Browser 侧栏可监测前台网页。监测不可用时保留已填时长与 SP，可重试或改用同一时长的普通专注。心流成功开始后才冻结 SP。

## 教务与网页操作

在「课表 → 教务导入」选择学校，系统自动填入已核验入口，也可选择其他入口或手动填写。天津工业大学的本科入口是 [URP 综合教务系统](https://jwxs.tiangong.edu.cn/login)。

登录并进入个人课表后，点击「读取课表页面」。侧栏优先列出旁边的网页，网页版优先列出本次打开的教务标签，Windows 桌面端通过所选 Chrome 或 Edge 的扩展列出可用标签。按标题和域名选择实际页面，再授予读取权限。Android 使用知星内置教务浏览器，进入课表后点击页面上的「读取课表页面」。四端均在发起处预览、确认保存，亦可使用文件导入。

在学校课表页面右键选择「知星 → 导入当前课表」，可以在侧栏确认导入。识别支持安徽师大的 EAMS 个人课表、兼容的 EAMS 系统及部分可见课表。

网页与侧栏的 AI 顾问都可以使用已授权的网页读取和操作能力。「设置 → 权限」管理目标网站读取与操作，「AI 顾问设置 → 权限」管理 Agent 的授权及重要动作审批。

## 构建和验证

先运行 `node web/scripts/build-imports.mjs` 和 `node web/scripts/build-workspace.mjs`，再运行 `node web/scripts/build-browser-extension.mjs` 及 `node web/scripts/build-public-site.mjs`。知识库源码更新时先运行 `node web/scripts/build-plugins.mjs --only=knowledge-base`。云端读写需要在对应 Supabase 环境应用[学习记录迁移](../supabase/migrations/20261127090000_study_records.sql)，并同时发布配套网页和账号服务页面。

[账号同步验收](../web/tests/browser-account-sync.qa.py) 使用隔离账号服务和实际的 SDK、网页及扩展。添加 `--desktop` 可启动独立配置的 Windows 桌面应用，添加 `--edge` 可使用 Edge。[工具栏](../web/tests/browser-sidebar.qa.py)、[教务](../web/tests/browser-academic-workflow.qa.py)及[独立监测组件](../web/tests/browser-flow-workspace.qa.py)均有独立浏览器验收脚本。

工具栏验收加上 `--resume-account` 可在同一浏览器配置中登录测试账号、创建任务并关闭最后一个知星标签，再通过工具栏打开原生侧栏，编辑任务并回到网页核对。输出目录由 `--output` 指定。

