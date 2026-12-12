# 网页账号服务：边界、配置与实际验收

## 最新进展（2026-11-16，覆盖下文历史状态）

### 已发布，真实登录验收进行中

最终进展：两个用户授权邮箱均已真实登录并保存不同昵称，两者刷新后各自昵称均恢复；第一账号已验证退出清除身份，第二账号当前保持登录。正常流程及可见账号资料切换验收通过。真实服务强制过期和跨账号令牌攻击测试未执行，不将模拟回归冒充此类证据；小规模 testing 发信模式保留。完整线上交付补充见 `web-account-2026-11-15.md` 顶部。

用户已完成第一个账号的真实验证码登录并保存昵称。随后人工浏览器验收确认：账号邮箱可见、保存状态成功；刷新后重新进入账号管理仍登录，昵称值与刷新前一致；点击退出后回到邮箱输入页，旧邮箱/昵称消失，显示“已退出登录”。恢复截图：`tmp/web-account-live-restored-2026-11-16.jpg`。第二个用户授权邮箱的 OTP 请求也已成功，等待本人输入完成第二账号登录。尚未把跨账号切换及服务端权限检查记为通过。

用户开启文件 URL 权限后，Cloudflare 接收 385/385 文件，已点击原 mindstellar 项目的生产「保存并部署」。后台显示“成功！您的站点已构建并部署到 https://mindstellar.pages.dev”。线上账号入口及邮箱表单可用，账号配置和账号模块 HTTP 200 且与发布包哈希一致。发布 ZIP SHA256：`E915A7E9695BB4EB75E8C2C7F3DB28F52101B1191FD915CC3CF5966B3270B49C`。部署截图：`tmp/cloudflare-account-deployed-2026-11-16.jpg`。

已在真实网页向用户明确授权的测试邮箱发送一次 OTP，服务返回成功，页面显示“验证码已发送，请查看邮箱”。截图：`tmp/web-account-live-otp-2026-11-16.jpg`。等待用户本人输入验证码；尚未据此宣称真实登录、恢复、退出或双账号服务端隔离通过。邮件模式保持 testing，本机资料仍独立。

用户随后报告 SMTP 已配置并成功发送测试邮件。后台模板编辑已解锁。已分别保存 Magic link or OTP、Confirm sign up 的中文主题和纯 `{{ .Token }}` 正文，移除了默认 ConfirmationURL 链接。保存按钮恢复禁用，注册邮件预览确认正确。截图：`tmp/supabase-otp-configured-2026-11-16.jpg`。后台 Monaco 编辑器的 fill 曾追加正文，已使用全选再输入修正并重新保存。

已重建 `tmp/sites-public/dist` 并生成 `tmp/mindstellar-web-account-2026-11-16.zip`（23,537,856 字节）。已打开原 Cloudflare mindstellar 项目的生产部署上传表单，但 Edge 扩展未开启 Allow access to file URLs，文件上传被明确拒绝；等待用户开启后继续。尚未点击保存并部署，线上仍为原版。用户的 SMTP 测试成功不等同于知星网页验证码登录验收；真实首次登录、恢复、退出及双账号隔离仍待执行。

浏览器连接恢复，已保存 Site URL 为 `https://mindstellar.pages.dev/`。后台确认新建 Free 项目默认发信服务禁止编辑邮件模板，默认邮件仅有登录链接；需先配置自定义 SMTP。官方依据：https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier 。

用户选择用自己的 163 邮箱做小规模测试。已在 SMTP 表单填好发件人、用户名、知星显示名、`smtp.163.com` 和端口 465；密码为空，尚未保存。等待用户本人生成授权码并直接填入后台后保存，凭据不进入聊天或仓库。截图：`tmp/supabase-smtp-ready.jpg`。

已核对 Cloudflare 原 mindstellar Pages 项目（无 Git 连接），当前 Production 为 `5e04ff59.mindstellar.pages.dev`；未创建新部署。验证码模板、真实收信、真实账号隔离及原网址更新仍待完成。

## 本轮已确认的范围

用户选择 Supabase Free，并确认：账号资料和本机资料分开；当前不做学习数据云同步、自动认领、上传或删除。仅网页版接入账号，Windows 和 Android 账号接入须等网页版实际验收完成。现有网址为 https://mindstellar.pages.dev/，2026-11-15 只读请求返回 200。

## 现有数据清单

| 数据 | 当前权威来源 | 本阶段策略 |
| --- | --- | --- |
| 学习任务、记录、课表、作息、事务、提醒、技能及业务设置 | 网页 `studyCockpitData_v2` 及已有仓储；Android SQLite | 本机资料，保持现有读写；不随登录认领，不上传 Supabase |
| 知识库正文、文件、目录授权 | 现有文档仓储、浏览器存储及用户授权目录 | 本机资料/文件，不上传；不把目录授权当作账号权限 |
| 自动备份、恢复前保护副本 | 本机备份服务与浏览器存储 | 保留；登录/退出不得清除 |
| 插件包、搜索索引、渲染缓存 | 插件存储和派生运行状态 | 设备缓存，不同步 |
| 外观、字体、公告已读及快捷键 | 浏览器偏好存储 | 设备偏好，不同步 |
| AI 服务凭据 | 现有平台专用凭据仓储或页面内存 | 敏感数据，绝不放入 Supabase 用户元数据或备份上传 |
| 账号身份、邮箱和账号显示资料 | Supabase Auth | 以不可变用户 ID 标识；仅当前会话读取/修改当前身份 |
| Auth 会话 | 官方 SDK 支持的会话存储 | 刷新/过期/退出由 SDK 管理；不自行实现令牌体系 |

本机资料不构成账号 A 的私有云空间；在同一个浏览器配置中切换账号，仍可访问这份本机资料。这是用户明确选定的模式。账号隔离验收针对 Auth 身份与账号资料；不得据此宣称业务资料已按账号隔离或完成多端同步。

## 信任边界

浏览器只持有 Supabase Project URL 与 publishable/anon 公钥，通过官方 Auth SDK 与 Supabase Auth 通信。服务端决定会话与当前身份；客户端用户元数据不作为授权角色。service_role、secret key、管理令牌、SMTP 密码不能进入网页、APK、Git 或验收截图。

本阶段不创建业务数据表、Storage 桶、Realtime 订阅、离线上传队列或迁移任务。新增业务云数据时必须另行确定 schema、RLS、冲突和回滚方案，不能直接上传整个本机数据库。

## 邮箱验证码及公开注册条件

查阅日期：2026-11-15。

- 邮箱 OTP 可用一次流程完成首次注册与登录，使用 `signInWithOtp` 和 `verifyOtp`；邮件模板需要包含 `{{ .Token }}`。[官方 OTP 文档](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- 默认 SMTP 仅发送给项目团队邮箱，当前限制为每小时 2 封，且不提供发送 SLA。因此仅可用于受限测试。公开注册须配置自定义 SMTP，并实际验证普通非团队邮箱收信。[官方 SMTP 文档](https://supabase.com/docs/guides/auth/auth-smtp)
- Free 当前提供 50,000 MAU、500 MB 数据库、1 GB 文件空间与 5 GB 出站流量；闲置项目可能暂停。此额度不等同永久免费或邮件服务免费。[当前价格页](https://supabase.com/pricing)

## 连接配置与发布前验收

1. 在用户自己的 Supabase 组织内建立 Free 项目，记录区域和 project ref；用户登录、条款和身份验证需本人完成。
2. 获取 Project URL 与 publishable 公钥，仅把公开配置提供给网页。不要将管理密钥填进客户端。
3. 将站点 URL 设为 `https://mindstellar.pages.dev/`；为验证码配置包含 Token 的邮件模板、合理过期时长和发送限流。
4. 未配置自定义 SMTP 时只标记“测试邮箱可用”。配置后使用非团队邮箱实测，才能标记“公开注册可用”。
5. 两个独立浏览器上下文及账号验证：首次注册/登录、刷新恢复、退出、错误码、验证码过期、会话刷新失败、账号切换后个人资料清空/切换；验证 A 的令牌不能修改 B 的身份。
6. 在原网址做以上实测，同时验证原游客本机资料字节不变。保留上一部署及本地导出备份，必要时回滚网页产物；不迁移或改写本机数据。

Mock 测试与真实服务验收必须分开记录。项目尚未连接、真实收信未验证时，不宣称注册服务已上线或已完成跨账号服务端隔离验收。

## 当前外部配置状态

- 2026-11-15，用户完成 Supabase 插件连接，明确选择 StellarMind 组织、东京区域。已创建 MindStellar Free 项目 `kizoeudcpkfwyjtgicfn`（`ap-northeast-1`）；项目接口返回 `ACTIVE_HEALTHY`。
- 已将 Project URL 和 publishable 公钥写入 `web/scripts/account-config.js`；没有将管理密钥放入网页。真实 `/auth/v1/settings` 请求返回 HTTP 200，确认 email=true、disable_signup=false、mailer_autoconfirm=false。此检查只证明连接及认证开关，不代表邮件送达或登录验收。
- Supabase 插件缺少修改 Auth 配置的接口。用户已报告登录 Supabase 和 Cloudflare，但浏览器工具仍未检测到外部浏览器连接；尚未修改 Site URL、验证码模板或 SMTP。
- 未取得原 Cloudflare Pages 的部署权限；保留现有 `mindstellar.pages.dev` 发布状态，不用旧 Sites 地址替换它。
- 所有本轮新增源码、构建/测试输出与缓存安排在 E 盘项目目录。不存在把用户本机资料上传云端的步骤。
- 已用 `node web/scripts/build-public-site.mjs` 重新生成静态发布候选 `tmp/sites-public/dist`，包含东京项目公开配置，邮件模式保持 testing。此目录尚未发布，不构成已上线登录服务。目录名称沿用旧构建工具，不代表改用旧 Sites 地址；后续部署目标仍为 `mindstellar.pages.dev`。
- 接入公开配置后，22 项领域/导航/设置测试与 4 项隔离浏览器测试全部通过。浏览器首轮因沙箱拒绝 CIM 进程查询而未运行；获得执行权限后顺序复验 4/4 通过。“未配置”测试显式注入空配置，不再依赖生产配置为空。

## 下一步后台配置

1. 打开 `https://supabase.com/dashboard/project/kizoeudcpkfwyjtgicfn/auth/url-configuration`，将 Site URL 设为 `https://mindstellar.pages.dev/`。
2. 在 Authentication 的 Email Templates 中，将 Magic Link 及首次注册使用的 Confirm signup 模板填写为本目录 `supabase-otp-email.html` 的内容，主题可用“知星 MindStellar 邮箱验证码”。保存后重新打开核对 `{{ .Token }}`；保留邮箱验证开启。
3. 使用项目授权的测试邮箱完成真实收信、验证码登录和会话验收。默认 SMTP 限制不能由前端配置消除。公开注册必须先配置自己的 SMTP 并实测普通非团队邮箱；SMTP 密码只填供应商后台，不放入仓库或聊天。
4. 在 Cloudflare 现有 MindStellar Pages 项目中发布 `tmp/sites-public/dist`，保留现有域名，记录上一部署以便回滚。发布方式以该项目现有配置为准；不能另建同名站点替代。
5. 在原网址重新执行两个独立账号/浏览器及本机资料保留验收，成功后再判定网页版实际交付。Windows、Android 账号接入仍未启动。
