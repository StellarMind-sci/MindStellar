# 2026-10-11 模型连接诊断与修复

## 确认的首发故障

本机加密连接中的 DeepSeek model 实际为 DeepSeek-v4.1-flash，protocol 为 openai，baseUrl 为 https://api.deepseek.com，maxTokens 为 2048，模型缓存为空。设置 → 保存 → 恢复 → 请求构造均原样保留这个值；没有发现目录解析将 name 写成 id 的证据。

真实 GET /models 返回：

- id: deepseek-flash，name: DeepSeek-V4.1-Flash
- id: deepseek-v4-pro，name: DeepSeek-V4-Pro

使用用户授权的专用测试密钥，经实际 secureProviderFetch 发出固定短文本请求：

| 唯一变化 | 路径及其余参数 | 厂商结果 |
| --- | --- | --- |
| model = DeepSeek-v4.1-flash | /chat/completions；stream=false；max_tokens=2048；未传 thinking；无工具 | HTTP 400，invalid_request_error；厂商明确列出支持的模型 ID 并指出所传名称不受支持 |
| model = deepseek-flash | 与上一请求相同 | HTTP 200，finish_reason=stop，有文本；55 token（输入33、输出22） |

首次失败请求编号：6b0e6f9d-c494-4016-8f55-c35002b43ca8。没有保存或回显测试密钥。

确认的根因是已保存配置把显示名称作为 API ID 发送，界面未提供清楚的目录选择和恢复指引。本轮未观察到最初输入该值的动作，因此不推断是用户手填还是更早版本写入。原错误处理进一步丢弃真实状态、错误码、参数与请求编号，只剩“参数不兼容”，掩盖了可修复原因。

## 已排除的线索

- 不是本次样本的端点或协议问题；同一端点、协议和密钥仅改 ID 即成功。
- 2048 max_tokens 在上述真实调用有效，未传不兼容温度、强制工具或流式选项。
- 默认思考模式的最小两轮 ping 工具调用实测均 HTTP 200，没有据此修改思考或工具协议。
- 目录使用 id 作为调用 ID；此前遗漏的是 name 的展示，不是把 name 转存为 id。

官方核对：[Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/)、[首次调用](https://api-docs.deepseek.com/)。2026-10-11 文档列明 deepseek-flash/deepseek-v4-pro，thinking 默认 enabled，max_tokens 接受1至393216；实际兼容性以上述真实响应为准。

## 代码修复

- 目录同时保留 id 与显示名称，新增“显示名称 · API ID”选择器，选择后需保存。手填 ID 不自动猜测或偷偷重写。
- 错误在适配器、本机 HTTP、传输层、设置页完整传递有限诊断字段：httpStatus、providerCode、param、requestId。请求编号可从 DeepSeek 固定格式错误中提取。
- 不传递厂商原始错误正文、用户消息、令牌或密钥；对结构字段做长度、字符、参数路径及秘密回显检查。
- 空输出或不完整结束不再被标为推理成功。
- 已保存连接恢复正确编辑基线；测试、目录和额度结果仅写回对应活动连接。避免测试其他连接改变 GPT 状态。
- 本机原 DeepSeek 记录已通过本机 API 修正为 deepseek-flash，保留原密钥及连接 ID；GPT 的活动选择和其他连接保持。

## 真实 HTML 验收

正式 HTML + 独立临时本机服务 + 进程内凭据存储 + 真实 DeepSeek：

1. 在设置输入错误模型名并保存，测试复现 HTTP 400。
2. 界面显示 HTTP 400、invalid_request_error、model、请求编号及目录恢复方法。
3. 读取真实目录，选择 deepseek-flash，密钥留空保存。
4. 实际推理成功。
5. 刷新页面恢复正确 ID，密钥输入保持空白。
6. 真实账户余额接口返回 available。
7. 删除连接后记录清空，浏览器持久存储无测试密钥。

入口脚本：tmp/deepseek-live-browser.mjs（密钥仅从标准输入读取）。
页面截图：tmp/deepseek-live-config.png。
回归覆盖目录、诊断、HTTP隔离、保存、恢复、非活动连接状态；模拟测试不替代上面列出的真实验收。

## GPT 与其他厂商边界

GPT 由用户确认此前可用，本轮保留其账户、活动模型 gpt-6-luna 及 App Server 实现。更新服务后真实只读结果：authStatus=connected；model/list=available 且包含所选模型；account/rateLimits/read=available。最小推理仍超时，不能标为真实推理回归通过。

进一步以固定文本记录 App Server 阶段（不记录账户信息或消息内容）：account/read、thread/start、turn/start 均成功，turn/started=inProgress，随后收到 error 且 willRetry=true，55秒本机期限到达后成功 interrupt/unsubscribe。错误被安全分类为 codex_request_failed；现有证据只能定位到 App Server 推理等待/重试阶段，不能断言是网络、厂商故障或账户问题。没有通过延长超时、替换模型或重新登录掩盖失败。证据：tmp/gpt-readonly-result.log、tmp/gpt-stage-result.log。

其他厂商未提供真实凭据，未进行真实推理验收；通用诊断与连接隔离改动有模拟回归，不能宣称所有厂商已验证。

## 浏览器注释处理

| 注释 | 当前实现及验证边界 |
| --- | --- |
| 1 | 大脑图标外围仅在取得新鲜、非估算、对应连接与模型的额度数据时显示剩余环；多窗口取最紧窗口，标为账户共享额度；API 金额余额显示在模型旁。打开及可见时每60秒更新，过期数据不画环。 |
| 2、3、11 | 移除管理用量入口、操作成功后的冗余状态句、设置已应用常驻文字，错误仍保留。 |
| 4 | 去除可见角色标签；使用系统界面字体；安全渲染常用 Markdown（标题、列表、强调、代码、引用、表格、链接），模型 HTML 不执行。不是完整 CommonMark 实现。 |
| 5 | 播放按钮缩小为气泡内线条图标。修复手动播放被自动播报开关阻止的问题，等待本地音色载入、按实际完成事件结束，支持取消及明确超时错误。隔离 Chrome 真实中文系统音色返回 completed；未人工听音验收。 |
| 6 | 浏览器识别模式启用 interimResults，转写实时预览到输入框，取消恢复原草稿；合成识别事件回归通过。未录制用户真人声音。自定义 HTTP STT 仍在录音结束后提交，不宣称支持流式转写。 |
| 7、8、9 | 模型目录移到左下模型按钮附近；附件菜单在文件按钮附近展开，删除目录成功后的说明句。 |
| 10 | 时间表可选具体计划；报告可选日期与获准板块，显示预览后添加、去重。修复“今日报告”包含全部历史以及发送时扩大范围的问题；实际发给 transport 的快照与自动摘要受所选范围约束。 |
| 12 | 应用按钮改为带勾图标及“应用”文字的圆角按钮，保留键盘操作及44px高度。 |

独立代码审查确认了报告自动摘要越界，已修复并用发送边界测试验证。882×676 与390×844真实 Chromium布局截图：tmp/advisor-final-882.png、tmp/advisor-final-report-882.png、tmp/advisor-final-390.png。截图采用隔离样例数据与正式CSS，不是用户聊天。

## 本轮验证环境

构建命令：npm run build:workspace --prefix web。
完整回归命令：npm test --prefix web（最终运行将 TEMP/TMP 指向项目 tmp/browser-temp）。
首次完整回归发现3个旧界面/模块夹具断言需随改动更新。随后系统盘无空间导致浏览器启动失败；只清理了本轮近期创建且没有运行进程占用的179个隔离测试目录，后续测试移到E盘。环境失败未算作通过。修正后的4组重点回归111项全部通过，最终完整回归退出码0：605项通过，0失败、0跳过，耗时347秒；日志见 tmp/full-regression-final-1011.log。
