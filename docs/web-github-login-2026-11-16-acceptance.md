# GitHub 登录渠道（2026-11-16）

用户追加要求：首次引导阶段完成后，为账号板块添加 GitHub 登录。首次引导已发布至原站；本阶段沿用现有 Web 账号管理，不改移动端、不提交或推送 Git。

| 要求 / 风险 | 实现与验证 |
| --- | --- |
| 新增 GitHub 渠道 | 邮箱登录表单下新增 GitHub SVG 图标及“使用 GitHub 登录”；首次引导、设置和添加账号共用入口。 |
| 授权后进入账号 | 同页跳转，Supabase SDK 2.119.0 PKCE S256；验证用户和资料后复用原账号槽事务。 |
| 多账号兼容 | 添加、切换、重复登录去重；取消授权与重复回跳保留原账号；浏览器实测通过。 |
| 凭据隔离 | 标签页仅保存短期 nonce 与 SDK verifier；临时会话留在内存，正式槽只接收 Supabase access/refresh；GitHub provider token 不写入持久存储或产品状态。 |
| 失败恢复 | 中文取消、超时、回跳失败提示；消费回跳后清理 URL；首次引导恢复账号步骤，其余回到账号设置。 |
| 本机资料 | 浏览器测试验证授权与失败前后本机记录一致。 |
| 外观与交互 | 复用按钮、焦点与动效；1280×900 桌面、390×844 深色大字号渲染通过，无横向溢出；截图见下。 |

验证命令（从 `web` 执行）：

```powershell
node --test --test-reporter=dot tests/account-manager.test.mjs tests/account-oauth.test.mjs tests/account-session-store.test.mjs tests/web-account.test.mjs tests/onboarding-state.test.mjs
node --test tests/account-oauth-browser.test.mjs tests/web-account-browser.test.mjs tests/onboarding-browser.test.mjs
node scripts/build-workspace.mjs
node scripts/build-public-site.mjs
```

当前结果：53/53 状态与 SDK 单元测试，9/9 Chrome 浏览器测试；两项构建成功。日志为 `tmp/github-login-unit-tests.txt`、`tmp/github-login-browser-tests.txt`。首次浏览器运行因沙箱无法查询进程归属而失败，获运行权限后通过。测试启动器均关闭本机目录连接与知识库文件系统，不访问正式学习数据。浏览器 OAuth 使用真实 SDK 与隔离 HTTP 响应，不能替代线上 GitHub 授权验收。本阶段未重跑整站全量测试，此前全量失败状态不被本报告覆盖。

独立审查发现并修复一项 P2：OAuth 兑换成功而资料加载失败时，调用方未撤销临时会话。回归先复现未撤销会话数为 1，再验证修复后为 0、发出 logout、原账号保留且能重试；审查复核已确认解决。另覆盖授权生成过程中取消、片段形式的拒绝回跳。

截图：`tmp/github-onboarding-desktop.png`、`tmp/github-account-desktop.png`、`tmp/github-account-narrow-dark.png`。

线上配置检查：Supabase Site URL 为 `https://mindstellar.pages.dev/`，与回跳同源；未增加宽泛域名白名单。用户已完成 GitHub OAuth App 的 Client ID/Secret 配置，复查 provider 列表显示 GitHub Enabled。配置要求为首页填写原站、Authorization callback URL 填写 `https://kizoeudcpkfwyjtgicfn.supabase.co/auth/v1/callback`，不允许无邮箱用户。密钥不进入仓库或聊天。

当前交付状态：GitHub 版本已发布到原站，Cloudflare 确认 396/396 个资源上传且部署成功；10 项关键资源 HTTP 200，SHA256 与发布 ZIP 完全一致，证据为 `tmp/github-publication-evidence.json`。真实 GitHub 授权、回跳及刷新保持登录均已通过。

已从线上账号页实际发起 GitHub 登录，成功到达 `Authorize 知星 MindStellar` 页面，显示读取邮箱权限 `Email addresses (read-only)`，重定向目标为项目 Supabase 域名。授权前截图：`tmp/github-live-authorization.jpg`。用户亲自点击授权并回复“已登录”后，实查知星账号页显示新账号；刷新页面、重新打开账号管理后，邮箱与用户 ID 保持一致，当前账号标记正确、原有两个账号记录保留。截图：`tmp/github-live-signed-in.jpg`。未修改用户昵称、头像或删除任何账号。

发布包：`tmp/mindstellar-github-login-2026-11-16.zip`，396 个公开资源，SHA256 `72fc41d0750cd5e844787f606d6b8f2647b55ba7a847b26f1913a8a11f306cc0`。相较已上线引导包仅 7 个账号/入口资源改变及新增 `modules/account-oauth.mjs`。原引导 ZIP 保留作回退；备用关闭账号服务包 SHA256 `b099985e0e83fdc7d9d032944d04ae1ceb2f973db3118971498f5339e726dd6d`。

参考：[Supabase GitHub 登录](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)、[PKCE 流程](https://supabase.com/docs/guides/auth/sessions/pkce-flow)、[同源重定向规则源码](https://github.com/supabase/auth/blob/master/internal/utilities/request.go)。
