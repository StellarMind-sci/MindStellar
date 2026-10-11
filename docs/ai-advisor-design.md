# AI 顾问实施契约（2026-10-07）

Q1–Q12 已确认：单一长驻顾问，全局悬浮按钮，可拖动/缩放/最小化/最大化窗口与左右、底部停靠。

## 全局约束

- 插件安装启用实际功能。所有卸载均需确认；顾问卸载停止运行、取消后台工作、撤销凭据，保留聊天、自定义设置、批注和批准历史。
- 所有修改先生成可编辑预览，仅 √ 提交，× 无业务改动。定时任务与自主行动分开管理。
- 自主行动默认关闭；初始 60 分钟、09:00–22:00，条件/频率/能力/时段/事件监听/预算均可配置；不强加每日四次上限。
- 网页由本机助手安全存储密钥及后台运行；Android 原生安全存储与持久调度。页面关闭后网页任务依赖助手运行；系统调度不承诺精确时刻或强制停止后执行。
- 可以按请求发送相关业务信息，按类别控制。密钥不能进入网页持久存储、备份、日志或模型上下文。
- 六家官方 API、本地和自定义兼容接口。订阅与 API 分开，未满足正式资格的登录说明限制，不借用其他客户端令牌。
- 报告三栏：顾问红笔批注、日期/板块引用、可编辑复制提示词。前两栏依赖插件安装；最新批注按块叠加，历史保留。
- 语音：系统播报、显式同意的浏览器识别、用户接入 STT 模型。
- 默认事件日期为空且保留旧数据；样例时间表明确标记，不注入默认真实数据。

## 模块契约

`state.aiAdvisor` 非秘密数据：`version/config/messages/proposals/annotations/jobs/activity/usage/window`。安装状态 `state.settings.plugins['ai-advisor']`。

`createAdvisorTransport()` 的异步方法：`status/configure/listModels/testConnection/chat/usage/disconnect/syncBackground/pollBackground/transcribe/uninstall`。`chat({config,messages,tools,signal})` 返回 `{text,toolCalls:[{id,name,arguments}],usage}`，不直接执行工具。

`initializeAdvisorWindow(api)`：`api.getData/updateData/send/decide/editProposal/transcribe/speak/stop`；返回 `open({reference?,text?})/render/setInstalled/dispose`。UI 不接触密钥、不直接写业务状态。

领域层导出 `createAdvisorDefaults/normalizeAdvisorData/getAdvisorTools/readAdvisorContext/proposeAdvisorTool/applyAdvisorProposal/evaluateAdvisorTriggers/createAdvisorJob`。提案 `{id,status,tool,args,before,after,summary,createdAt}`；批准时重新检查快照，拒绝冲突。

报告集成 `api.advisor.isInstalled()/annotate(reference)/reference(reference)`；引用是不可变的日期、block IDs 与当时聚合数据，不是任意 HTML。

## 实施任务

1. 领域模型、权限工具、预览/取消/批准/冲突、触发器、定时任务：先失败再实现。
2. 厂商协议、本机加密助手、模型发现/连接/断开/usage/STT、后台队列：真实本地协议测试与凭据泄漏检查。
3. 窗口：真实浏览器的引用、聊天、预览、拖动/缩放/停靠、语音和生命周期。
4. 报告与样例：安装限制、按块红笔、历史、范围引用、提示词；布局细节。
5. 原生层与正式集成：安全凭据、持久任务、web/mobile 全回归、构建及文档。

目录非 Git 仓库；在指定开发副本工作，不建 worktree、不提交/推送/发布。工作者写集互不重叠；主执行者修改集成层。
