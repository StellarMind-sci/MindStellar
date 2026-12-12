# ② 网页登录持久化验收 · 2026-11-24

## 问题与处理

修复前，Chrome、Edge 均复现：登录后彻底退出测试浏览器进程，以同一普通配置目录打开同一网址，SDK 凭证仍保存在磁盘，界面却回到未登录。原因是启动只读取标签页的 `sessionStorage` 当前账号，没有跨浏览器启动保存选择。

- 增加持久的上次成功选择 UUID；凭证仍只由 Supabase SDK 的各账号槽位保存，不复制 access/refresh token。
- 已打开标签继续使用各自选择，刷新也不会被另一个标签切换。没有标签选择的新窗口才恢复上次选择，并验证服务器会话及账号资料。
- 主动退出留下明确的空选择标记，关闭重开不会自动进入其他已保存账号。即使另一标签最后选择了 B，A 标签退出后新窗口仍保持未登录，已打开的 B 标签继续使用 B。其他账号凭证、学习资料不随之删除。
- 网络错误不再统一转换成 401，也不清除有效凭证或原选择。恢复联网后重试原账号；现有账号列表仍支持手动重试进入。
- SDK 先发出 `SIGNED_OUT`、后返回请求错误时，在账号索引锁内再次检查凭证，同步标记“需重新登录”；如并发登录已写入新凭证，则保留该会话。
- 升级兼容：已有标签在成功验证后补记其选择；旧版冷启动只有一条正常账号记录、有凭证且从未有退出标记时，尝试验证后恢复。多条旧记录且没有已知选择时不猜测，需要用户从已有列表选择一次，不要求重新输入仍有效账号的密码。
- OAuth 回调继续依赖原标签选择与 epoch，回调缺少标签选择时不会借用全局默认账号完成关联。

## 验证证据

| 场景 | Chrome | Edge |
| --- | --- | --- |
| 普通窗口登录，全部测试进程退出，同网址/同配置重开 | 通过 | 通过 |
| 过期 access session 由真实 SDK 轮换 refresh token | 通过 | 通过 |
| 两个真实标签分别使用 A/B，刷新 A 保持 A | 通过 | 通过 |
| 启动 Auth 网络错误保留凭证，恢复联网后进入原账号 | 通过 | 通过 |
| 点击退出并关闭重开保持未登录，B 槽位仍可使用 | 通过 | 通过 |
| 服务器拒绝会话后清除当前身份并标为需要登录 | 通过 | 通过 |

测试使用实际安装的 **Chrome 157.0.8103.80** 和 **Edge 157.0.4341.60**，均为 **非 headless、非 incognito 的普通窗口**，各用独立持久配置目录。每次关闭会检查 Windows 测试自有进程树已退出，再复用该配置；并非只刷新页面或清空某个变量。最终 **2/2 场景组通过，0 失败，exit 0**，耗时 51.3 秒。

```powershell
node --test web/tests/account-persistence-browser.test.mjs
node --test web/tests/account-manager.test.mjs web/tests/account-identity-manager.test.mjs web/tests/account-oauth.test.mjs
node --test --test-name-pattern='normal real Chrome|unresponsive Browser.close' web/tests/chrome-browser-lifecycle.test.mjs
node --test web/tests/account-oauth-browser.test.mjs
```

账号、身份与 OAuth 回归 **64/64 通过**，覆盖旧版唯一/多账号迁移、退出标记、断网重试、磁盘选择写入失败回滚、SDK 清除凭证的状态同步，以及既有身份关联、密码恢复、账号隔离、会话替换和注销保护。浏览器关闭与清理回归 **2/2 通过**，真实 SDK GitHub 回调及正式 onboarding/设置入口回归 **2/2 通过**。全部为本轮新运行的结果。

证据文件：

- `tmp/account-persistence-browser-results.txt`
- `tmp/account-persistence-unit-results.txt`
- `tmp/account-persistence-browser-lifecycle-results.txt`
- `tmp/account-persistence-oauth-browser-results.txt`
- `tmp/account-persistence-chrome.png`
- `tmp/account-persistence-edge.png`

两张截图均已检查，展示重启后恢复的隔离账号页面。它们用于验证登录状态，不作为整站视觉验收。

## 边界

真实浏览器与项目锁定的 `@supabase/supabase-js 2.119.0` 配合本地隔离 Auth/账号服务 HTTP 夹具。夹具模拟验证码、服务器身份验证、refresh token 轮换、断网及会话失效；没有访问生产 Supabase，没有登录、更改、注销任何真实用户账号，也没有修改用户日常 Chrome/Edge 配置。测试服务器地址在每组内保持不变；并未将不同 origin 的浏览器存储当作可共享。

本子任务未部署、未提交、未推送，也未修改插件或视觉代码。生成产物由主任务统一构建。本次依据本地实际 SDK 实现，并核对 [Supabase setSession](https://supabase.com/docs/reference/javascript/auth-setsession) 与 [refreshSession](https://supabase.com/docs/reference/javascript/auth-refreshsession) 文档。
