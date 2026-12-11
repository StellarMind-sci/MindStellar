# 网页完整账号交付与验收

日期：2026-11-16。范围：原网页版个人账号，沿用 Supabase Free 和 https://mindstellar.pages.dev/。本机学习资料保持独立；本轮不构建 Windows/Android 账号，不提交或推送 Git。

## 原要求对应

| 原编号 | 实现 | 验证与边界 |
| --- | --- | --- |
| 注释 1 | 左下角恢复“设置”；登录头像、图片失效回退、完整 UUID/未登录提示；键盘可访问 | 导航领域测试、真实 Chrome 集成、桌面/窄屏截图通过 |
| 注释 2 | 昵称与头像裁剪；验证码/密码登录；密码设置与找回；最多 5 个账号及分标签选择；退出、移除本机记录、永久注销；链接现有数据管理 | 账号协调器、SDK+HTTP、视图与真实 Auth/RLS/Storage 验证分别记录；真实恢复邮件及用户操作待末尾清单 |
| 注释 3 | 删除默认账号页长解释段落；必要限制收进状态、帮助和危险操作确认 | Chrome 渲染检查；注销后果和错误恢复提示保留 |
| 补充要求 1 | 后台 OTP 6 位，600 秒有效；旧 6–10 位码仅在过渡截止前接受 | 后台已保存；截止 `2026-11-15T19:59:50.110Z`；新邮件已发送，用户于本轮明确回复“已成功登录” |
| 补充要求 2 | 沿用组件、SVG、110/170/230ms 动效；局部更新保留草稿与焦点；减少动态效果支持 | 1440/390/320px、大字号/深色、dialog 关闭焦点恢复通过；实体触屏软键盘未测 |
| 补充要求 3 | 短标签与就地反馈，保留必要提示 | 与注释 3 合并实现，独立列出验收 |

## 本地测试与审查

- 构建 `node web/scripts/build-workspace.mjs` 通过。
- 聚焦测试：领域、服务、导航与布局合计 72 项。受限环境首次运行 67 通过、5 个浏览器场景被 Windows 进程查询权限阻止；在允许测试查询自有进程的环境复跑，这 5 项全部通过。输出：`tmp/account-final-focused.txt`、`tmp/account-final-browser.txt`。
- 真实 Chrome 发现默认 WebP 会携带 ICCP。客户端现在在 Canvas 重新编码后删除 ICCP/EXIF/XMP，并同步 RIFF 长度和 VP8X 标记，保留透明通道。实际裁剪保存的 Blob 交给生产服务器校验器解码通过；最后单独复测 1/1：`tmp/account-avatar-final-browser.txt`。
- 独立客户端审查复现 3/3 通过；取消已有账号交接时凭据、索引和当前选择回滚问题关闭。服务端上传恢复、公平重试批次和 Vault-only 调度认证复核通过。报告：`tmp/account-client-review.md`、`tmp/account-service-review.md`。
- 全网页回归 `npm test`：1466 项，1398 通过、62 失败、6 跳过。输出 `tmp/account-full-web-tests.txt`。失败涉及 AI 顾问/插件、知识库、技能树、时间表等，也包含 1 个账号恢复场景的启动等待超时，不能宣称整站 GREEN。该账号场景单独复跑 1/1 通过，输出 `tmp/account-recovery-isolated-retest.txt`；暂未确认全量负载下超时的根因，不能把单次通过当作已彻底解决其偶发性。
- 与上一版发布 ZIP 比较，源模块差异只涉及账号、导航、共用图标及接入。另将旧发布资源提取到隔离目录，运行同一知识库 composer 测试，复现同一 `getEmbeddedApi` 为 undefined 的失败（`tmp/account-baseline-knowledge-result.txt`）。这证明该项早于本次变更；未把这一复现泛化为其余 61 项均已归因，也未擅自修改其他模块。

## 真实云端验收

已记录两次迁移：`account_profiles_private_avatars_deletion`、`account_service_maintenance_schedule`；生产 `account-service` 版本 1。定时任务每分钟运行，实际 HTTP 200、Cron succeeded。

最终 44 项真实检查全部通过，完整无秘密证据在 `tmp/account-live-final-evidence.json`；前一轮 36 项记录保留在 `tmp/account-live-evidence.json`。覆盖：

1. Admin API 创建专用临时账号、真实密码登录、昵称从 metadata 首次迁移。
2. A 只能读 A；匿名不可读；直接资料写入、跨账号 RPC、伪造 owner、普通用户调度请求均拒绝。
3. 资料版本保存与 409 冲突；真实 Chrome WebP 经客户端处理后由 Deno 解码、Storage 上传；本人可下载，B/匿名不可下载；直接浏览器上传拒绝。
4. local 退出后，仍未自然过期的旧 JWT 被 Edge、资料 RLS 和 Storage RLS 拒绝；另一个独立会话保留。
5. 服务端拒绝 5 位密码；当前密码修改成功；旧密码失败、新密码成功；撤销其他会话后当前会话保留。
6. 已登记但未知结果的上传阻止注销完成；晚到上传落库后恢复、清理头像并删除 Auth 用户；丢失响应后凭回执仍能确认完成；旧 JWT 不能访问；重复恢复不增加 revision。
7. 正常注销清除第二个测试账号及头像。首次测试结束后 `authUsers=2`、`testUsers=0`、`avatars=0`、`pendingUploads=0`、`pendingDeletions=0`；用户原有两个账号未用于删除或改密。
8. 追加真实 Auth Recovery 六位码校验、恢复会话改密、旧密码拒绝和新密码登录；真实 `delete.confirm` 错码拒绝、正确码删除和无 Auth 回执恢复均通过。

这组验收使用 Admin API 创建测试账号，不证明真实注册邮件投递。新增恢复和注销用码由 Auth Admin `generateLink` 生成，再交给真实 Auth/生产 `delete.confirm` 校验，不发送到测试邮箱，因此不冒充 SMTP 收信验收。在途上传案例从仅服务角色可调用的 OTP 边界后测试夹具建立；普通注销案例则经过真实 OTP 验证。

临时 `account-acceptance` 函数只接受 Vault 调度凭据；全部验收完成后已替换为恒定 404 的版本 5，并开启 JWT 门控，已没有验收/创建/删除逻辑。没有向客户端写入管理密钥。

用户随后亲自登录并保存头像。助手检查当前 `StellarMind` 账号，刷新后 UUID、昵称和私有头像恢复一致，未改写用户资料，截图 `tmp/account-v2-live-profile.jpg`。末次云端核对：原 2 个 Auth 用户保留，测试用户 0、用户资料 1、用户头像 1、待上传和待注销均 0。

安全 advisory：私有表无用户 policy 的 3 个 INFO 是预期的拒绝访问设计；泄露密码检查未启用为原 Free 方案限制，没有升级付费。

## 后台配置与发布

- OTP 由 8 位/3600 秒调整为 6 位/600 秒；安全改密保持开启；仍用既有 SMTP。
- Recovery 模板采用 `docs/supabase-recovery-email.html` 的中文数字验证码正文；已重新打开确认正文持久保存，保存按钮处于禁用状态。
- 发布前旧生产部署：`feed00a2-2837-4291-b486-8afdeba3ef2e`。
- 正式包：`tmp/mindstellar-account-v2-2026-11-16.zip`；SHA256 `ae4b5dd583c73d0b4d67fb3ce626b6ae15db40c77827ab45495a840d86cec288`；392 个公开资源。
- 紧急包：`tmp/mindstellar-account-v2-emergency-2026-11-16.zip`；SHA256 `d45eda84398b7a051ab87ff1d3a75c37bf84533116aa427d5ae350c0bed4c7ba`。使用新版静态资源但清空公开账号配置，账号服务入口暂不可用；保留新版会话槽位和学习资料。恢复正式包后重新验证会话，不倒退到旧单账号写入协议。
- 不回滚已完成的永久注销；不自动删除表、私有桶、任务或 Vault 配置。
- Cloudflare 已显示“成功”，392/392 文件上传完成并发布到原网址。线上 index、公开配置、workspace bundle、manager、avatar editor/format、view、navigation 共 8 个文件 HTTP 200，字节及 SHA256 与发布包一致，见 `tmp/account-publication-evidence.json`。部署截图 `tmp/account-v2-deployed.jpg`；新版已打开并成功发送真实验证码，截图 `tmp/account-v2-live-otp.jpg`。

## 未知上传的运维恢复

正常上传失败、最终提交响应丢失、版本冲突及旧对象清理可由登记和定时任务收敛。若上传传输结果真正未知且没有对象落库，账号注销保留 pending。

处理时先在 `account_private.uploads` 按目标 UUID/路径定位记录，对照 Storage 请求日志和实际对象状态。若对象存在，由 `avatar.recover`/定时任务恢复即可。只有有证据确认原上传已终止时，管理员才可调用 `public.account_service('avatar.abort', jsonb_build_object('uid',目标UUID,'path',登记路径))` 将该登记标记清理，再由正常 Storage API worker 和注销任务重试。保留诊断证据；不得仅按记录年龄推定终止，不直接 SQL 删除 storage.objects，不手工把删除任务标记 completed。

## 仍需本人操作的端到端验收

- 已完成真实新邮件登录：用户亲自输入并回复“已成功登录”；真实头像显示、同一 UUID 和昵称在刷新后保持。
- Recovery 的 Auth 验证、改密和重新登录已通过临时账号验收；恢复邮件的实际投递/本人输入尚未验收。助手不读取或代填用户密码/验证码。
- 注销的真实 OTP 验证、硬删除、清理和回执已通过临时账号验收；真正发送注销验证邮件的整段流程尚未验收，只可对明确授权的可删除邮箱账号执行。现有两个账号不会用于该测试。
- 实体手机软键盘与触屏裁剪未做真机验收。
