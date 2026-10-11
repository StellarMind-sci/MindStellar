# 顾问重制与全局绿色实施计划

> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement task-by-task. Track steps with checkboxes.

**Goal:** 将正式软件主题绿色改为 #53B559，完成已批准的顾问窗口、输入、设置与接入修订。

**Architecture:** 沿用现有模块与安全边界；先落地共享主题，再实现会话与引用数据契约，最后连接窗口、设置与真实服务。网页和 Android 共用可共用的业务逻辑，凭据仍由各自安全存储管理。

**Tech Stack:** JavaScript ES modules、CSS、Node test runner、现有浏览器测试、Vite/Capacitor、Android Java。

**Spec:** docs/ai-advisor-ui-redesign.md

## Global Constraints

- 主绿色 #53B559；米白底、版式、数据和用户自定义设置保留。普通文本对比度至少 4.5:1。
- 外部文件 UTF-8 文本/Markdown/JSON/CSV，单个 1 MiB、最多 5 个、总计 100000 字符，不静默截断。
- 业务变更仍需批准，凭据不得进入网页持久状态、日志或模型上下文。
- 不改根目录旧原型，不提交、推送、发布或生成 APK。
- 订阅接入须核实官方资格；不以假登录、假额度或借用其他应用令牌替代。

## Review Focus

1. 主题覆盖导致浅绿底白字不可读：任务 1 测试对比度及最终计算样式。
2. 切换会话时请求仍在运行：任务 2 固定请求所属会话，结果不串线。
3. 引用后撤销权限或卸载插件：任务 2 发送前重新校验。
4. 切换设置标签时丢失草稿或意外保存密钥：任务 4 覆盖往返切换和持久状态检查。
5. 用量刷新失败或旧连接测试结果迟到：任务 5 标记陈旧值、拒绝覆盖新连接状态。

## Task 1：全局主题

Files: web/知星MindStellar-v1.0.html、web/scripts/soft-ui-runtime.js、web/modules/learning-experience-styles.mjs、web/modules/timetable-styles.mjs；新增 web/tests/theme-colors.test.mjs。检查正式知识库页面的主题引用，纳入同一替换范围。

Interfaces: CSS --accent=#53B559；新增 --accent-ink 与 --on-accent 分别承担浅底绿色文字和绿色底文字，衍生浅色均由主色生成。不得修改科目语义色及品牌色。

- [x] 添加测试：正式页面和运行时注入样式最终主色为 #53B559，普通文字对比度 >=4.5；涵盖浅/深主题。
- [x] 运行 node --test tests/theme-colors.test.mjs（web），确认针对旧色失败。
- [x] 更新主题源与组件硬编码色，实心按钮使用 --on-accent；保留已有用户数据。
- [x] 重跑主题测试，浏览器检查导航、时间表、报告、设置、知识库及顾问颜色。

## Task 2：会话、引用与提示词契约

Files: web/modules/ai-advisor-domain.mjs、ai-advisor-service.mjs、ai-advisor-runtime.mjs；tests/ai-advisor-domain.test.mjs、ai-advisor-service.test.mjs。

Interfaces: state.aiAdvisor 增加 conversations、activeConversationId；消息保留旧结构并增加 conversationId。service 新增 createConversation()、selectConversation(id)、listReferenceSources()；send(text,references,options) 保留现有签名。引用包含 kind、sourceId、label、snapshot；文件引用另含 name、mime、text。config 增加 stylePromptOverrides，以风格 ID 为键。

- [x] 写测试：旧消息进入默认会话；切换后不发送其他会话历史；进行中请求结果归属原会话；撤销引用权限拒绝发送；文件逐项与总量限制；风格覆盖独立且不替换用户基础提示词。
- [x] 运行 node --test tests/ai-advisor-domain.test.mjs tests/ai-advisor-service.test.mjs，确认新增断言失败。
- [x] 在 defaults/normalize 中增加兼容字段，服务端统一验证引用、历史与提示词，保留批准及清理失败保护。
- [x] 重跑同组测试，要求全部通过。

## Task 3：窗口与输入重制

Files: web/modules/ai-advisor-window.mjs、ai-advisor-window-styles.mjs、ai-advisor-runtime.mjs；tests/ai-advisor-window.test.mjs。

Interfaces: 保留 initializeAdvisorWindow(api) 返回接口；api 增加 openSettings() 和任务 2 会话方法；输入功能使用 conversation/report/plan 标识，只改变引导，不授予权限。

- [x] 添加浏览器测试：圆形入口、图标名称、原点动画/减少动画、设置跳转、会话选择、附件移除、麦克风与发送位置、边缘停靠和拖离恢复；保留现有语音及忙时草稿测试。
- [x] 运行 node --test tests/ai-advisor-window.test.mjs，确认新增测试失败。
- [x] 用现有线性图标或本地 SVG 构建控件，删除停靠工具栏，接入会话/引用 API，渲染真实模型状态。
- [x] 重跑窗口测试，并在 976×676 与 390px 宽度检查截图、溢出及键盘焦点。

## Task 4：设置选项卡与应用

Files: web/modules/ai-advisor-settings.mjs、ai-provider-catalog.mjs；web/companion/assets/vendor/；tests/ai-advisor-settings.test.mjs。

Interfaces: 保留 initializeAdvisorSettings(api)；局部 draft 不持久化，apply 调用既有 updateConfig/configure/configureStt。连接有未应用变更时不测试旧配置。内置风格编辑写入 stylePromptOverrides。

- [x] 添加测试：六个子标签、用量属于模型连接、跨标签草稿保留、应用后持久化、密钥不持久化、风格恢复默认、成功失败提示不被覆盖。
- [x] 运行 node --test tests/ai-advisor-settings.test.mjs，确认新增测试失败。
- [x] 实现图标标签和右下应用按钮；按设计替换基础默认提示词但不覆盖已有自定义值。逐个核实并本地缓存厂商 Logo，保留来源记录。
- [x] 重跑设置测试，检查窄屏与离开时未保存提示。

## Task 5：连接、订阅与额度

Files: web/modules/ai-advisor-transport.mjs、ai-provider-catalog.mjs、ai-advisor-service.mjs；web/companion/server.mjs、providers.mjs、vault.mjs；按核实结果调整 mobile/src/ai-advisor-native.mjs 及对应 Advisor Java 实现。Tests: ai-advisor-transport.test.mjs、ai-companion.test.mjs、mobile/tests/ai-advisor-native.test.mjs。

Interfaces: 各连接声明认证与用量能力；usage 条目区分 balance/quota/request_usage，并含 source/unit/window/observedAt/freshness。新增授权动作须同时实现相应传输端，不只添加 UI。

- [x] 核实 OpenAI 官方当前流程、应用准入与 Pi 源码；记录可实现路径和需要用户注册/审批的步骤，未核实不得启用登录按钮。
- [x] 为 HTTP 401/403/404/429、网络异常、供应商脱敏错误、旧请求迟到、用量陈旧标记写失败测试；官方允许的授权路径增加取消、到期、刷新、撤销与安全存储测试。
- [x] 运行 node --test tests/ai-advisor-transport.test.mjs tests/ai-companion.test.mjs（web）确认新断言失败。
- [x] 修复错误传播及状态覆盖；实现已核实可支持的授权/额度能力。保留不支持状态与官方管理入口，不虚构功能已完成。
- [x] 重跑对应 web/native 测试；需应用资格而阻塞的能力单独报告。

## Task 6：集成验收与同步

Files: web/tests/ai-advisor-integration.test.mjs、mobile/src/index.html、mobile/public/scripts/、mobile/www/、mobile/android/app/src/main/assets/public/；docs/ai-advisor-progress.md。

- [x] 添加集成断言：页面导航、安装状态、设置入口、主题一致与权限/批准旧行为。
- [x] 分别执行 web 与 mobile 的 npm test，要求无失败、无意外跳过。
- [x] web 执行 npm run build；同步正式 HTML 到 mobile/src/index.html 时保留原生启动和离线字体处理，同步所需资源。
- [x] mobile 执行 npm run build 和 npx cap sync android；原生代码变更时执行离线 :app:compileDebugJavaWithJavac，不生成 APK。
- [x] 检查正式页面和移动端截图、资源一致性，记录实测命令与结果，明确真实账号/设备未验证项目。

## 执行选择

建议主代理在当前会话逐项实现：会话、窗口、设置之间的契约耦合较多，集中集成可减少不一致。用户已批准并执行完成；最后一轮设置修复按独立文件范围并行处理，主代理统一集成验证。不再增加设计文档。最终证据与平台限制见 docs/ai-advisor-ui-execution.md。
