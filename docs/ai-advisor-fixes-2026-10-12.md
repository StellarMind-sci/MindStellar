# AI 顾问六项修复验收（2026-10-12）

本记录对应本次六项修复请求；与此前文件生成、附件解析阶段的记录分开。修改保留在当前工作区，未提交或发布。

## 1. 订阅连接与供应商规则

修复 Windows 打开授权浏览器时等待启动器退出、取消被串行状态读取阻塞、超时后残留 RPC 请求，以及 turn/completed 早于 turn/start 返回时丢失完成通知的问题。取消会中断当前登录初始化或状态请求；失败后释放待处理登录状态，允许重新连接。RPC 超时/中断会退役本项目拥有的子进程，不终止用户的 Codex 进程。

真实模型请求超时还来自 `respect_system_proxy` 被写到 TOML 根层；移入 `[features]` 后配置回读确认生效，同一账号和模型的调用恢复。重启本机服务后，网页 `/api/advisor` 的 `testConnection` 实测 10.32 秒返回 HTTP 200，`ok:true` 与 `data.ok:true`。未延长 HTTP 超时。

ChatGPT 使用 Codex App Server 官方授权。Claude 会员 OAuth 不开放给第三方通用应用；界面明确提供普通 Anthropic API Key 替代入口。GLM Coding Plan 使用专门 Key/端点且限制支持工具名单，知星不在当前名单中，不能冒充已支持套餐。普通智谱/Z.ai API Key 与套餐连接分开说明。

参考：[OpenAI App Server](https://learn.chatgpt.com/docs/app-server)、[Claude 使用限制](https://code.claude.com/docs/en/legal-and-compliance)、[智谱支持工具](https://docs.bigmodel.cn/cn/coding-plan/tool/others)、[Z.ai 支持工具](https://docs.z.ai/devpack/tool/others)。

## 2. 附件通过默认应用打开

附件点击读取 IndexedDB 中的完整 Blob，发送给本机服务保存为临时原件副本，再调用 Windows 文件关联。不硬编码记事本、WPS 或其他应用。采用二进制流传输，不使用文字预览或截断后的提取内容。后端校验本机会话、来源、CSRF、名称、类型和实际字节数。

直接打开 HTML、非 Windows 或缺少本机桥接时，中文说明限制并下载完整原文件。可执行文件和脚本等类型采用下载替代。成功打开的临时副本保留，避免默认应用尚在读取时被删除。

测试覆盖 17 MB 完整原件、Blob 身份、截断上传拒绝、非法名称和类型、会话/CSRF。实际默认应用关联因电脑配置而异；自动测试使用注入的启动器，不声称已经目视验收 WPS 等应用。

## 3. 重命名与中文错误

重命名确认和失焦保存共用一次性提交状态，移除编辑框前解除失焦处理；Escape 取消不会再次触发保存，失败时保留可重试草稿。浏览器测试覆盖 Enter/blur 竞态、取消、重复操作及保存失败。

新增统一中文错误转换，覆盖顾问窗口、设置、请求进度、语音及课表导入相关入口；识别供应商认证/额度/网络/取消等错误，未知英文异常使用中文通用提示，底层诊断保持独立。

## 4. 实际设置工具与 PPT 内容

新增 settings_read/settings_update。设置权限默认关闭；开启后可发现工具。页面设置、学习目标和顾问偏好采用白名单字段；学习目标同时要求学习权限。修改先生成 before/after 提案，用户批准后才保存，检查期间设置是否变化，并将真实执行结果继续交给模型。设置摘要含学习目标时，历史同时标记学习来源，撤销学习权限后过滤这些历史内容。

create_file 的 PPT 路径支持获准附件中的 PNG/JPEG、原生可编辑图表及表格。图片按 attachmentId 解析实际 Blob；图表包含真实 chart XML 与嵌入的 Excel 数据，不是截图或占位说明。历史附件受当前权限和上下文白名单约束。

测试覆盖权限开关、提案批准与反馈、撤销权限后历史过滤、真实服务调用生成 PPT，并解包检查图片、图表和嵌入工作簿。

## 5. 系统与风格提示词

共享默认常量用于配置、界面与请求。按用户提供的七段系统提示词和三个三段风格提示词保存；只迁移可识别的旧默认内容，保留用户自定义内容。每次发请求时动态替换最新顾问名称，默认 AI 顾问；不发送字面量 {name}。

测试覆盖原文段落、默认迁移、最新名称替换和实际请求风格内容。

## 6. 三条位置注释

- 编辑消息支持 Ctrl+V 文件/图片，与添加附件共用校验；批次失败保持原草稿，取消只清理本次新增附件。
- 交流风格支持自创风格重命名/删除、预设移除/恢复，并至少保留一种。管理其他风格时保留当前未应用选择和提示词草稿。
- 应用按钮改为浅绿色圆形勾选图标，保留“应用设置”可访问名称和提示；桌面、移动及缩放下的命中区域由浏览器回归检查。

## 最终验证

- 最终核心回归：34/34 通过（提示词、设置工具、真实服务工具集成、风格、附件桥接、取消恢复、中文错误）。
- 认证与协议专项：82/82 通过。
- 首轮全量：758 项，741 通过、15 失败、2 取消。失败包含旧文字/宽度断言，以及 Windows 测试浏览器的进程快照/清理时间预算问题；不能称为全量全绿。
- 功能浏览器复验：首轮失败的 13 项功能用例全部通过，另 2 项风格管理/草稿用例通过。覆盖 PPT 下载、设置保存、移动/缩放布局、错误提示、模型选择器和正式主题。
- 第一次复验脚本误包含没有匹配用例的窗口测试文件，启动钩子停留；已精确结束该次测试进程树，改为正确文件完成其余 4 项及主题测试。其日志中的 runner 终止不计为功能通过。
- 独立窗口交互专项此前 81/81 通过，覆盖重命名和粘贴。
- 风格管理及应用图标截图：`tmp/advisor-style-management.png`。
- 测试辅助器生命周期独占复验：15/15 通过，0 失败、0 取消，171.29 秒；正常关闭、连续三次失败、父进程先退出及早期退出的回收均通过，测试自有进程/目录无残留断言通过。日志 `tmp/chrome-lifecycle-final.log`。
- 首轮全部失败/取消项已按相关组复验通过；没有再次执行整套 758 项，不将分组复验描述成第二轮全量全绿。
- Windows 测试辅助器的进程快照预算从 3/5 秒改为有界 15 秒；精确 profile、PID 与创建时间边界不变。新增 3.1 秒慢快照回归先失败后通过。
- 生产构建通过；未提交、推送或发布。

复现命令（在 web 目录）：

```powershell
npm run build
node --test --test-concurrency=1 tests/ai-advisor-prompts.test.mjs tests/ai-advisor-settings-tools.test.mjs tests/ai-advisor-tools-integration.test.mjs tests/ai-advisor-style-management.test.mjs tests/ai-attachment-open.test.mjs tests/ai-codex-recovery.test.mjs tests/ai-user-errors.test.mjs
node --test --test-name-pattern='formal embedded settings apply' tests/theme-colors.test.mjs
```

本次证据日志位于仓库 `tmp/`：`advisor-six-final-core.log`、`advisor-six-final-build.log`、`advisor-six-live-subscription-green.log`、`advisor-six-rerun.log`、`advisor-six-browser-final.log`、`advisor-six-theme-green.log`。全量原始结果为 `advisor-six-full-tests.log`，保留其失败记录而不覆盖。
