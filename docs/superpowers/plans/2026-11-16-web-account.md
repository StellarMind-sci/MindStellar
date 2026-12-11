# 网页完整账号 Implementation Plan

> **For agentic workers:** 使用任务职责分工、TDD 和独立审查执行；按下面契约实现并在本文件记录进度。禁止提交、推送或创建其他平台账号实现。

**Goal:** 在原网页版交付已批准的个人资料、密码/恢复、多账号、注销与简洁设置入口。

**Architecture:** Supabase Auth 管身份；account_profiles 管昵称/头像引用及生命周期；私有 Storage 和 Edge Function 管对象、版本提交及可恢复注销。浏览器使用每 UUID 独立 SDK 槽位，账号协调器对 UI 发布非敏感状态，学习业务数据保持本机。

**Tech Stack:** 原生 ES modules、现有 SVG/CSS 动效、supabase-js 2.119.0、Supabase Postgres/RLS/Storage/Edge、node:test 和现有 Chrome 浏览器测试。

**Spec:** `docs/account-experience-design-2026-11-16.md`（已批准）

## Global Constraints

- 只涉及网页版账号；Windows、Android 账号和学习资料云同步不在本轮范围。
- 所有新增文件及验证产物继续放 E 盘，不提交或推送 Git；复用现有脏工作区，不丢失既有改动。
- 原网址 https://mindstellar.pages.dev/，原 Supabase 项目 kizoeudcpkfwyjtgicfn；不升级付费，不更换 SMTP。
- 最多 5 个本机账号；按标签页选择当前账号；6 位新邮件 OTP；新密码至少 6 个字符。
- 头像原图最多 5 MB、1600 万像素、静态 JPG/PNG/WebP；512×512 WebP 最多 512 KB；私有保存。
- 密码、验证码、Auth token、删除回执不得进入业务 state/备份/日志；管理密钥不进入前端。
- 退出、切换、注销不上传/清除本机学习资料。永久删除测试只使用明确创建用于删除测试的账号。
- 保留 SVG/无障碍、110/170/230ms 动效、8px 最大位移、减少动效、320/390/1440px 与深浅主题。

## Review Focus

1. A 的晚到上传/保存/登录响应不得改变 B 的 UI；任务 1/2/3 测试绑定 owner+generation。
2. 删号与在途头像并发不得产生可访问的遗留对象或提前报成功；任务 1 实测 pending/重复清理。
3. 旧 JWT 在退出/注销后仍未过期时不得读取私有资料/头像；任务 1/5 用真实 RLS 验证。
4. 双标签同账号替换、刷新轮换、存储写入失败不得产生双份 refresh token 或错退新会话；任务 2 覆盖交接和迟到事件。
5. 输入中 busy 状态切换、弹窗取消、窄屏软键盘不得丢草稿/焦点或重复发信；任务 3/4 浏览器验收。

## 固定接口

### 后台 HTTP

`POST /functions/v1/account-service`，JSON `{action,...payload}`；正常 `{data:...}`，失败 `{error:{code,message}}` 并使用对应 HTTP status。所有错误 message 是固定用户中文，不含原始异常。

- `profile.get` → `{id,email,display_name,avatar_path,revision,lifecycle}`。首次读取由服务端从 Auth metadata 幂等迁移昵称。
- `profile.save {display_name,expected_revision}` → 同资料结构。
- `avatar.save {image_base64,expected_revision}` → 同资料结构；只收处理后的 WebP，服务端复核并通过 Storage API 写入。
- `avatar.remove {expected_revision}` → 同资料结构。
- `delete.request` → `{challenge_id,expires_at,resend_at}`。
- `delete.confirm {challenge_id,otp,receipt}` → `{status:'pending'|'completed'}`；receipt=浏览器生成 32 随机字节的十六进制串。
- `delete.status {receipt}` → `{status:'pending'|'completed'|'unknown'}`；无需仍有效用户 token，秘密哈希查任务，不接受任意目标 UUID。
- `maintenance` 只允许服务端调度身份；重试未完成对象/删除任务，清理已完成 24h 回执；不供 publishable 客户端调用。

除 delete.status 外用户动作需要 Bearer；服务端核验 Auth user/session。资料/头像写入走服务，浏览器不能直接写库/桶。头像读取通过 Storage SDK `download(avatar_path)` 使用该账号的 token。

### 浏览器协调器

`createAccountManager({createClient,config,storage,tabStorage,events,now,randomBytes})` → `start(),getState(),subscribe(fn),send(email,options),verify(token),loginPassword(email,password),beginAdd(),cancelFlow(),switchAccount(id),logout({localOnly}),removeAccount(id,{localOnly}),saveName(name),saveAvatar(blob),removeAvatar(),sendRecovery(email),verifyRecovery(token),resetPassword(password),changePassword(current,password),retryOtherSessions(),enterRecovered(),requestDeletion(),confirmDeletion(otp),resumeDeletion(),dispose()`。

上述异步操作失败以状态 message 显示并返回 false，成功返回 true；内部错误不作为未处理 Promise 泄漏。需要预先准备视图的 beginAdd/cancelFlow 同步调用即可。`send` options 可为 `{resend:true}`；其余流程使用当前 state.flow。

`getState()` 精确投影：
```
{status:'loading'|'signed-out'|'signed-in'|'logout-pending'|'deleting',
 user:null|{id,email,name,avatarUrl,revision},
 accounts:[{id,email,name,current,needsLogin}],
 busy:false|动作名, message:'',
 flow:null|{kind:'login'|'add'|'recovery'|'password-recovery',step:'email'|'otp'|'password'|'complete',email:'',resendAt:0},
 deletion:null|{challengeId,expiresAt,resendAt,status}}
```

`start` 恢复本标签当前选择并查服务端；没有选择不自动登录列表首项。`beginAdd` 不清空 A；`cancelFlow` 不覆盖 A。未登录的 send/verify 自动建立 login flow。已登录 sendRecovery(user.email) 是 password-recovery；未登录或添加过程中是 recovery。恢复成功停 complete，enterRecovered 才激活。状态里绝不含密码/OTP/token/回执；前端生成回执由 manager 专用存储管理。

`initializeWebAccount()` 继续返回 `{enabled,render,dispose}`，增加 `getState,subscribe` 供导航。UI 调用 manager 而非裸 SDK。`render(host)` 初始化或重挂同一内容，状态变化局部更新，不重建正在编辑的表单。

## Task 1: 服务端资料、私有头像和注销

**Files:** 新 `supabase/account-schema.sql`、`supabase/functions/account-service/index.ts`、`handler.mjs`、`image.mjs`；测试 `web/tests/account-service.test.mjs`。迁移名由 CLI 生成（CLI 不可用时保留命名 SQL 通过 MCP apply_migration 记录），不可用 execute_sql 绕过 DDL 迁移要求。

**Interfaces:** 上述后台 HTTP；纯 handler 采用依赖注入以测试真实路由/状态逻辑；SQL RPC 仅 service_role 执行，private helper 限 RLS 布尔验证。公网 action 接受明确定义字段，禁止客户端决定 ownerId/路径。

- [ ] 写并运行失败测试：未认证/错 owner、409、图像格式/尺寸/动画、挑战过期/重复、Auth 验证返回其他 UUID、响应丢失后回执、在途上传阻止完成、清理失败 pending、重试不重复删除。
- [ ] 实现上述 API，私有表/桶/有效 session RLS、幂等资料引导、版本提交和注销后台调度。所有外部删除须 Storage API，不能 SQL 删 storage.objects 冒充删除文件。
- [ ] `node --test web/tests/account-service.test.mjs` 全部通过；输出精确部署文件列表与调度安装 SQL（如需秘密，使用服务端 Vault，不打印）。
- [ ] 独立审查权限、失败收敛及真实部署前包。云端部署/真实测试由主代理统一做。

## Task 2: 账号协调器、SDK 与服务适配

**Files:** 新 `web/modules/account-manager.mjs`、`account-service-client.mjs`、`account-session-store.mjs`；测试 `web/tests/account-manager.test.mjs`。现有 web-account-domain.mjs 保留门控及兼容测试，不借此移动业务状态。

**Interfaces:** 固定接口的 manager 和 backend action；config 现有 url/publishableKey，新增 otpLength 可缺省 6、legacyOtpMaxLength 过渡。

- [ ] 写失败测试：A 添加 B 失败/取消、切换失效 B 仍留 A、A保存迟到、重复 UUID/5槽、分标签指针、离线退出/移除、恢复不提前登入、换密码后退出others、删除恢复及旧槽迁移。
- [ ] 实现每 UUID 唯一持久 SDK 客户端和临时内存 flow；SDK 锁协调移交；账号索引更新使用跨标签锁避免丢槽；不把 refresh token 另存索引。存储失败可恢复、不得破坏原账号。
- [ ] 服务适配器每次捕获 owner+token，请求不随活动指针变化；头像 Blob URL 及时释放。
- [ ] `node --test web/tests/account-manager.test.mjs web/tests/web-account.test.mjs` 通过；暴露与 UI 一致的接口，逐项反馈未实现情况。

## Task 3: 账号视图与图片裁剪

**Files:** 改 `web/modules/web-account.mjs`；新 `account-view.mjs`、`account-view-styles.mjs`、`account-avatar-editor.mjs`；必要图标仅改 `experience-ui.mjs`；测试 `web/tests/account-view-browser.test.mjs`。

**Interfaces:** 消费 manager 固定接口；initializeWebAccount 返回供导航订阅的公开投影。数据管理跳转通过 `MindStellarExperience.api.workspace.settings('data')` 或实际已暴露 workspace API（先核对宿主），导出用现有 `MindStellarExperience.data.exportBackup()`。

- [ ] 先用浏览器测试确认新布局/动作尚不存在；用可控 manager 验证所有 UI 操作参数、草稿/焦点保留、错误与互斥状态，不只查源码文字。
- [ ] 实现登录切换、资料编辑、安全弹窗、多账号列表、退出/删除确认；使用 SVG 和局部 DOM 更新。完成回执后清理视图；pending 能重开继续。
- [ ] 裁剪拖拽/缩放/键盘、静态格式/5MB/1600万像素验证、512 WebP/512KB 输出；失败和取消释放 Blob。
- [ ] 真实浏览器桌面/320/390、大字号/深浅/减少动效截图；`node --test web/tests/account-view-browser.test.mjs` 通过。

## Task 4: 导航与完整集成回归

**Files:** 改 `workspace-navigation.mjs`、`workspace-navigation-styles.mjs`、`learning-workspace-runtime-entry.mjs`、旧账号浏览器测试及配置；新增/调整集成测试 fixture；不改 native 副本。

- [ ] 失败测试覆盖“设置”、头像/回退、完整ID/focus tooltip、正常账号流程的 SDK+HTTP 集成；原旧 UI 断言更新为新产品行为而非删掉测试。
- [ ] 通过显式 account 参数订阅导航投影；一个按钮含头像与设置文字，注销/退出立即清除头像。原宿主 render 能重开同一账号页面。
- [ ] 执行账号领域/服务/浏览器与 workspace-navigation、settings-content-width 相关回归；构建 `node web/scripts/build-workspace.mjs` 与 `node web/scripts/build-public-site.mjs`；产物仅 E 盘。
- [ ] 独立代码审查：所有本次文件和 Spec/Review Focus，修复实质问题并补测试。不提交或推送。

## Task 5: 后台配置、原网址发布与真实验收

**Files:** 部署脚本/回滚记录、`docs/web-account-2026-11-16-acceptance.md`、Recovery 邮件模板；必要后台配置仅原项目。

- [ ] 先记录当前 Auth 配置、原部署和账号表空状态；复核真实 Free 配额；使用 MCP 部署迁移和云函数，再运行 RLS/advisors。
- [ ] 创建明确用于验收的临时 Auth 用户，验证 A/B 权限、头像、退出旧 JWT、注销/重试；不对现有两个用户做删除/密码重置。
- [ ] 后台 OTP6、expiry600、新密码至少6、Recovery 模板与必要重认证配置；先兼容旧码再收紧；确认真实邮箱新码（本人输入，勿读取秘密）。
- [ ] 兼容回滚包与生产包可审核后，发布原 Cloudflare Pages；对原网址做文件哈希、HTTP、浏览器验证。
- [ ] 逐项记录 V1–V12：真实云验收与模拟分列；实际密码/OTP 需用户输入时明确剩余步骤，不把本地通过写成完成。

## 执行记录

- 2026-11-16：用户批准 Spec 并要求继续。计划固定以上接口后执行；不再次请求批准同一设计或 routine 实施选择。
- 当前 checkout 有大量既有改动；每个任务限定 owned_paths，不清理、不覆盖无关文件、不改 .git。
- Ruling：采用独立职责并行工作与集成前审查，由 dispatching-parallel-agents 工作流管理；计划中固定 API 保证各任务可独立测试，主代理负责交界与云端。无授权的 commit 步骤均省略，证据保存于 E 盘文档/测试输出。
- Task 4 部分：导航身份投影测试先 RED（缺失函数），实现后与原导航领域回归 6/6 GREEN；真实渲染待集成。
- 接口补充：retryOtherSessions() 单独重试改密后撤销其他会话，避免要求用户再次改密；不新增敏感投影。
- 后台基线：组织 plan=free；项目 ACTIVE_HEALTHY；公共表0/云函数0/头像对象0/已有账号2；数据库10,999,475 bytes。原OTP8位、过期3600秒；Site URL已是原站。
- 任务1–4已实现并完成独立复核。72项账号聚焦场景已通过；36项真实云端检查已通过。详见 docs/web-account-2026-11-16-acceptance.md；全站回归另有失败，不宣称全站GREEN。
- 任务5：表/权限/私有桶/服务/定时任务已部署，Recovery中文验证码模板已重新打开核对，原Cloudflare网站已发布且8项关键文件HTTP/哈希一致。临时验收用户全部清理；原2个用户保留。真实用户6位验证码已发出，等待本人在网站输入；密码恢复、真实邮箱注销仍须明确记录端到端验收边界。
- 最终补充：用户已亲自登录并上传头像，刷新保持同一UUID/昵称/头像。临时账号真实Recovery码与delete.confirm验证追加通过，最终44项云端检查GREEN。验收入口已置为恒定404并启用JWT门控。恢复/注销两类邮件实际投递尚未验收；全量回归1398通过/62失败/6跳过，账号启动超时单独复跑通过，完整边界见验收文档。
