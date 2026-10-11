# 个人端 AI 连接阶段验证（2026-10-09）

本阶段完成个人端的本地实现与自动化验证，不代表用户已验收，也不代表真实厂商账号已成功授权。2026-10-08 的成品曾被用户拒收，不能作为本次完成证据。

## 使用新版

成品为 `desktop/dist/personal/MindStellar-win32-x64/MindStellar.exe`，须保留整个目录。旧版 `desktop/dist/MindStellar-win32-x64` 未覆盖。此构建未签名、未对外发布。

1. 打开新版应用 → 设置 → 插件 → 安装 AI 顾问 → AI 顾问设置 → 模型连接。
2. 点击“添加连接”，分别保存厂商 API Key 或官方适用的 ChatGPT 套餐登录。编辑已有连接时，空白密钥沿用该条保存的密钥；不回显明文。授权须本人在官方页面完成。
3. 从按厂商分组的列表选择模型；聊天窗口也可切换。可用“浏览器中打开”进入本机网页，须保持 Windows 应用运行。连接测试可能计费，由本人决定是否执行。

## 已验证能力

- 多厂商及同厂商不同账号并存；稳定连接 ID 将模型、凭据和后台状态绑定。旧单连接记录可迁移，切换模型不丢失已完成任务或未确认结果。
- 当前 Windows 用户 DPAPI 加密保存；本机网页与原生窗口使用同一注册表。界面、公开状态、学习数据备份不包含明文密钥；失败写入不覆盖已有连接。
- 本机后端只监听 `127.0.0.1` 动态端口，校验 Host/Origin、会话和 CSRF；静态资源白名单、路径边界、大小/并发/超时及取消均有测试。后端不可达不暗中降级到临时密钥仓库。
- 官方适用的 ChatGPT 授权、账号模型目录、刷新/撤销和 Responses 完成事件适配。使用本应用注册的客户端，不借用 Codex 令牌、网页登录 Cookie 或其他应用登录态。
- “应用设置”改为页内右下角 48px 图标，随页面滚动，不是视口悬浮按钮。907px 和 390px 视口检查了位置、命中、可访问名称与对比度。

## 本轮新鲜验证

以下完整运行全部 exit 0，且失败、取消和跳过均为 0。

| 范围 | 命令（在相应目录执行） | 结果 | 日志 |
| --- | --- | --- | --- |
| Web 全量 | `npm test` | 547/547 | `tmp/oct9-personal-web-final.log` |
| Mobile 全量 | `npm test` | 96/96 | `tmp/oct9-personal-mobile-final.log` |
| Desktop 全量与当前成品窗口 | 设置 `MINDSTELLAR_PACKAGED_QA=1`、`MINDSTELLAR_VISUAL_QA=1` 后 `npm test` | 30/30 | `tmp/oct9-personal-desktop-packaged-final.log` |

额外独立检查：成品窗口 1/1，核心与复核回归 51/51。新竞态测试曾 RED（3 通过、11 失败），修复后 14/14 GREEN；旧导航及报告夹具专项从 20/23 修复至 23/23。保留相应 `tmp/oct9-personal-*.log`，不以修订断言掩盖功能失败。

真实 Windows 成品验收使用当前用户 DPAPI、本机 HTTP 入口及隔离供应商接口，验证两条密钥独立保存、网页切换后请求正确接口、移除一条不影响另一条，以及隔离知识库窗口返回。供应商为夹具，不是用户生产账号。

早期并发完整运行出现过原生窗口启动 `Runtime.enable` 超时（29/30，另一重复运行 411/412），发生在模型请求前；这些运行不算通过。上表随后单独进行的成品全量 30/30 是最终证据。应用内浏览器检查因本机 ACL 无法启动，改用隔离 Chrome 和实际打包的 Electron 窗口，未操作用户现有标签页。

## 构建与成品一致性

Web 构建、Mobile Vite 构建、`npx --no-install cap copy android` 均成功；未生成 APK。移动端共享模块、脚本、厂商素材与 Android 已复制的构建文件逐字节比较，结果见 `tmp/oct9-personal-mobile-parity.log`。知识库返回 Android 的 `index.html`。

当前 Windows 成品 ASAR 中 73 份源码/脚本/资源与工作区逐字节一致，包含新多连接注册表和本机后端，见 `tmp/oct9-personal-artifact.log`。EXE SHA-256：

```text
fc708498b309192b04c83c7a68ac8c5e01ac569bbfcc2606331b9f46c015dbb3
```

逐张检查的当前截图：

- `web/demos/ai-personal-web-907.png`、`ai-personal-web-390.png`：完整本机网页和嵌入式应用图标。
- `web/demos/ai-personal-chat-models-907.png`：聊天窗口分厂商模型选择。
- `web/demos/ai-native-models-907.png`、`ai-native-login-907.png`、`ai-native-login-390.png`：当前 Windows 成品及窄屏订阅配置。

## 必须保留的边界

按 configure-ai 技能核实厂商能力后保留以下限制，不把身份登录误报为模型可调用：

- ChatGPT 的真实账号、套餐额度、模型访问及本产品准入仍由 OpenAI 决定，尚需本人登录验证。[官方登录流程](https://developers.openai.com/siwc/token-sharing-open-source/sign-in)、[资格说明](https://developers.openai.com/siwc/quickstart)、[模型与推理](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)。
- Claude 个人订阅不允许第三方复用；GLM Coding Plan 仅适用于官方支持的工具和用途。本产品保留两家普通 API Key，不宣称通用订阅连接。[Anthropic 限制](https://code.claude.com/docs/en/legal-and-compliance)、[GLM 使用规则](https://docs.z.ai/devpack/usage-policy)。
- Android 保留原生 API/Keystore 路径，本阶段没有新增订阅 OAuth、改动运行时 Java、生成 APK 或真机验收。
- 单独双击 HTML 或普通静态服务器仍只保存会话内密钥；新版安全持久化网页需要 Windows 本机后端。未开放 LAN、手机访问或云服务。
- 本机服务面向可信当前计算机，不隔离恶意本机进程或前端 XSS。网页和桌面的学习数据不自动同步，同时打开多个页面时后台上下文以最近同步为准。
- 未使用真实厂商密钥、完成真实账号授权或执行付费调用；未提交、推送或公开部署。下一步仅为用户本人选择账号后的真实验证。
