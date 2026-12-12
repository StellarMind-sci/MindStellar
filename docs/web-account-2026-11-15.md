# 网页账号本地实现与验收（需求 2）

## 2026-11-16 线上交付补充（覆盖下文最初未部署状态）

- 已通过 Cloudflare 原 mindstellar Pages 项目发布，保留 `https://mindstellar.pages.dev/`，385/385 文件上传成功。首页、账号配置、账号模块、工作区运行时及设置运行时均 HTTP 200，内容 SHA256 与本次发布目录相同。
- 用户完成 163 SMTP 配置并报告测试邮件成功；首次注册和再次登录模板均已保存为中文数字验证码邮件。
- 两个用户授权的真实邮箱均完成 OTP 登录并保存不同昵称。第一账号刷新恢复成功，退出后清除身份；切换第二账号后显示第二邮箱，昵称与第一账号不同，第二账号刷新后也正确恢复。没有替用户修改已选择的昵称。最终页面保留第二个账号登录状态。
- 此次真实验收覆盖上述正常流程及账号切换的可见资料边界；并未声称完成跨账号令牌攻击测试或真实服务强制会话过期测试。失效会话、竞态、错误码及两个独立浏览器的异常回归仍以原 26 项本地/模拟测试为证据。
- 当前使用用户选择的 163 小规模测试发信方案，`emailDelivery: testing` 保持不变；没有宣称面向普通用户的发信能力已完成生产验收。业务学习数据仍属本机资料，不上传、不认领、不随账号退出删除。Windows/Android 账号接入未启动。
- 截图：`tmp/cloudflare-account-deployed-2026-11-16.jpg`、`tmp/web-account-live-restored-2026-11-16.jpg`、`tmp/web-account-live-second-2026-11-16.jpg`。

本次仅实现网页账号。用户已选择 Supabase Free，并确认本机资料与账号分开；登录、退出或切换账号不认领、不上传、不删除本机资料。未部署，保留 https://mindstellar.pages.dev/。

## 数据边界

| 数据 | 权威与保存位置 | 本次处理 |
|---|---|---|
| 邮箱、稳定账号 ID、昵称 | Supabase Auth | getUser 服务端验证后显示；昵称仅用于展示，不作为权限 |
| 会话 | Supabase SDK 持久化与刷新 | 独立 mindstellar-web-account-session 键，不进入业务 state / 备份 |
| 学习钟、时间表、事务、报告、提醒、插件设置 | 原本机存储 | 保留，不迁移、不改归属、不上传 |
| 知识库文件及索引 | 原 IndexedDB / 本地目录 | 保留，不上传 |
| AI 顾问凭据与 ChatGPT 连接 | 原独立连接模块 | 不关联知星账号 |

本机资料是同一浏览器设备共享资料，不宣称账号之间的业务资料隔离。没有新增业务表、RLS、云文件、同步队列或数据库迁移。账号删除、换绑邮箱、设备列表及业务同步不属于本阶段。

## 实现

- 主导航左下角改为语义 SVG“账号”，进入设置的“账号管理”；其他设置仍可访问。
- 邮箱 OTP 首次验证创建账号，重复验证登录；不自动弹登录或发信。
- 昵称保存、会话恢复、退出本机登录、中文失败反馈。
- 账号变化同步清除旧身份；请求代次阻止过期请求恢复旧资料。昵称 PUT 使用捕获并验证的同一 bearer token，防止共享 SDK 会话变化将 A 的修改写入 B；不额外持久化 token。
- 未配置时显示服务尚未开放，本地功能仍可用。
- Desktop IPC、NativeStorage、Capacitor 及非 HTTP(S) 页面禁用账号入口，保留原“设置”。Android 源码未修改。
- SDK 固定为 @supabase/supabase-js 2.119.0。公开配置只接受 HTTPS URL 和 sb_publishable_ key，拒绝 service_role / secret。

## 配置与真实服务验收待办

已将东京 Free 项目 `kizoeudcpkfwyjtgicfn` 的 URL 与 publishable key 填入 `web/scripts/account-config.js`，真实 Auth settings 接口返回 200；没有写入 service_role、secret、PAT 或数据库密码。后台 Site URL 和 `{{ .Token }}` 邮件模板仍待配置。模板文件为 `docs/supabase-otp-email.html`。本次不处理 magic link / URL session。

`emailDelivery` 默认是 `testing`（缺失时也按测试状态），配置 URL/key 后界面明确提示仅支持已授权的测试邮箱。只有自定义 SMTP 真实收信与公开注册验收通过后，才可显式改为 `public`；这个字段不改变服务端限制，也不能替代真实收信验证。

公开注册需自定义 SMTP；默认发件仅限项目团队授权邮箱且有严格限流。必须在真实项目上用两个邮箱及两个独立浏览器验证收信、首次注册、再次登录、刷新、过期/撤销、退出、昵称隔离、限流与断网恢复。模拟验收不代表 SMTP、公开注册或真实项目已可用。

## 验证

运行命令时 TEMP / TMP 设为 `E:/Projects/知星MindStellar/tmp`，npm 缓存也在此目录。

```powershell
node web/scripts/build-workspace.mjs
node --test web/tests/web-account.test.mjs web/tests/workspace-navigation.test.mjs web/tests/settings-shell-contract.test.mjs
node --test web/tests/web-account-browser.test.mjs web/tests/settings-content-width-browser.test.mjs
```

浏览器测试使用实际 Chrome、实际 Supabase SDK 和模拟 HTTP 服务，不创建真实账号。覆盖发送失败、无效验证码、资料保存、重开恢复、退出切换、过期身份拒绝、独立双浏览器、原本机存储保留、原设置可达与原生能力门控。截图在 `tmp/account-desktop.png` 和 `tmp/account-narrow-dark.png`；已人工检查桌面及 390px 深色大字号渲染。

最终记录：workspace 构建通过；账号/导航/设置契约 22/22 通过；账号浏览器与原设置布局回归 4/4 通过（含两个独立浏览器）。模拟服务不等于真实 Supabase、SMTP 或公开注册验收。

## 已查阅官方资料（2026-11-15）

- https://supabase.com/docs/reference/javascript/auth-signinwithotp
- https://supabase.com/docs/reference/javascript/auth-verifyotp
- https://supabase.com/docs/reference/javascript/auth-onauthstatechange
- https://supabase.com/docs/reference/javascript/auth
- https://supabase.com/changelog.md
- https://github.com/supabase/agent-skills/tree/main/skills/supabase
- https://github.com/supabase/agent-skills/tree/main/skills/supabase-postgres-best-practices
