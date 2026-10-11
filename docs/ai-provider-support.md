# AI 接入：网页版独立本机服务

当前实现更新于 2026-10-09。本轮仅修改网页版及其独立本机服务，没有移植、构建或更新 desktop/mobile。

## 启动

双击 web/打开知星网页版.cmd，浏览器打开 http://127.0.0.1:18765/。需要本机 Node.js；ChatGPT 订阅还需要官方 codex.exe，本机已用 codex-cli 0.160.0 验证初始化与登录地址生成。可通过 MINDSTELLAR_CODEX_PATH 指定可执行文件路径。

开发调试可执行 npm run start:headless --prefix web，在终端按 Ctrl+C 停止。双击入口以隐藏进程保持服务运行；重复打开入口复用已启动服务。没有安装系统服务或开机自启项。

原 file:// 页面的学习记录不会自动迁移到 HTTP 页面：先在旧页面“设置 → 数据管理”导出备份，再在新页面导入。原文件及数据不自动删除。直接双击 HTML 仍可使用临时 API Key，但受 CORS 限制且不能进行订阅登录。

## 接入矩阵

| 入口 | 实现与协议 | 模型和用量 | 验证状态 |
| --- | --- | --- | --- |
| ChatGPT 订阅 | Codex App Server 自管 ChatGPT 登录及任务 | model/list；account/rateLimits/read 的百分比、窗口与重置时间 | 已实测官方登录地址生成和取消；账户登录、套餐推理需本人验收 |
| OpenAI API | 服务端 Chat Completions，独立 API Key | 模型目录；组织用量未接入，提供官方控制台 | 协议和失败路径已自动化验证；真实 Key 待验收 |
| Anthropic API | 服务端 Messages、x-api-key | 模型目录与手填；账户额度不可自动查询 | 同上 |
| DeepSeek API | 服务端 OpenAI 兼容协议 | 模型目录；官方 user/balance，逐币种显示 | 同上 |
| GLM / 智谱 | 普通 API Key；国际站/中国站独立配置 | 模型目录不支持时可手填；不推算余额 | 同上 |
| Google Gemini | generateContent、x-goog-api-key | 模型分页；账户额度不可自动查询 | 同上 |
| OpenRouter | 服务端 OpenAI 兼容协议 | 模型目录；当前 Key 的限额/消耗，不冒充账户余额 | 同上 |
| Ollama / LM Studio / vLLM | 本机回环 OpenAI 兼容接口 | 动态目录或手填；无账户余额 | 模拟接口验证；需用户启动本机模型 |
| 自定义 | 显式 OpenAI Chat Completions / Anthropic Messages | 目录或手填，能力以服务实际支持为准 | 远程仅 HTTPS；不开放局域网私网访问 |

Claude 个人订阅及 GLM Coding Plan 不作为本产品的通用顾问订阅入口。官方厂商的控制台、区域与协议分开管理，不能把订阅账户当成普通 API Key 使用。

## ChatGPT 认证与任务

调用官方 account/login/start，参数为 {"type":"chatgpt"}；由 Codex 返回 authUrl 并管理回调。知星打开系统浏览器，等待通知，同时用 account/read 兜底确认状态。登录等待、取消、失败与已登录分开显示。

每个账户使用知星自己的 Codex 配置目录。子进程不继承开发助手的 CODEX_HOME、OPENAI_API_KEY 或其他模型凭据。凭据配置为 cli_auth_credentials_store="keyring"，由 Codex 使用系统凭据库；不读取或复制开发助手的 auth.json，也不自行交换 OAuth 令牌。

模型目录通过 model/list 获取；任务通过 thread/start 和 turn/start 执行，只有 turn/completed 的 completed 状态算成功。取消时按 threadId/turnId 中断；失败不会保留已连接绿灯。重新登录保留原账户 ID，既有模型连接不串号。

任务禁用终端、文件操作、插件和其他代理；只提交知星允许的动态工具请求。工具先返回“尚未执行、等待本机审查”，随后由原有权限及提案确认流程处理，不绕过用户确认。账户限制和模型授权由官方决定。

退出调用 account/logout，报告本机退出结果，不声称已经撤销所有远程授权。额度显示源于 account/rateLimits/read，保留时间窗、来源、刷新时间与重置时间；不把使用百分比换算为余额或 token 数。

## API 与错误恢复

网页只调用同源本机接口，由服务端发送厂商请求，解决浏览器直接访问厂商造成的 CORS 限制。每条连接有独立 connectionId；密钥留空只复用该条连接，切换厂商、区域或端点不会自动复用其他连接凭据。

保存配置、读取模型和推理通过是三个独立状态。错误区分密钥无效、权限不足、模型缺失、参数/协议不兼容、限流、额度不足、超时和服务不可达，不直接展示可能含密钥的厂商正文。

Windows API Key 和连接数据使用当前用户 DPAPI 加密，默认数据目录为 %LOCALAPPDATA%\MindStellarWeb；可用 MINDSTELLAR_DATA_DIR 指定隔离测试目录。密钥不写浏览器 localStorage/sessionStorage、备份、URL或日志。订阅令牌完全交给 Codex 管理。

本机服务限制精确 Host/Origin、会话 Cookie、CSRF、请求体大小、并发及静态资源白名单；凭据目录和服务端源码不可通过 HTTP 读取。仅供可信单机当前用户使用，不是多租户或公网服务。

## 官方依据

- [Codex App Server：账户、模型、任务与用量](https://learn.chatgpt.com/docs/app-server)
- [Codex 认证与凭据存储](https://learn.chatgpt.com/docs/auth)
- [Gemini generateContent](https://ai.google.dev/api/generate-content)
- [Z.ai API](https://docs.z.ai/api-reference/introduction)
- [OpenRouter API](https://openrouter.ai/docs/api_reference/overview)
- [DeepSeek API](https://api-docs.deepseek.com/)
- [Anthropic API](https://platform.claude.com/docs/en/api/overview)

参考了用户指定的 Aeolus config.py、model_connections.py、chatgpt_account.py、runtime.py、tasks.py、app.py 和 README.md：采用独立账户、后端持有凭据、模型目录不等于推理成功的设计。没有照搬风神仅支持 Responses 的厂商限制；知星仍使用各厂商适用的协议。

## 验证记录

完整 Web 回归 npm test --prefix web 为 585/585 通过（日志 tmp/web-model-config-final.log）。最终审查补充取消时序回归后，node --test web/tests/ai-web-server.test.mjs 为 15/15 通过；新增测试已先验证失败再修复通过。针对性测试覆盖官方请求结构、漏通知恢复、重新登录、账户隔离、退出、工具提案、取消任务、额度错误、HTTP 安全边界和实际 HTML 宽窄屏。

已在全新隔离配置中实启 codex-cli 0.160.0，确认初始化成功、未借用现有登录态；account/login/start 返回 auth.openai.com 地址后立即取消，未提交账户凭据。

实际 Windows DPAPI 经 HTTP 保存、服务重启恢复及断开清理验证通过。一键启动脚本已实际运行，127.0.0.1:18765/api/health 返回 {ok:true,app:mindstellar-web}，并打开网页。

真实用户登录、账户套餐推理和各厂商真实 API Key 调用尚未验收。自动化测试使用假凭据与模拟远端，不能据此承诺所有厂商账户在所有网络环境中可用。

