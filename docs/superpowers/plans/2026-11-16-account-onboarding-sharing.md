# 账号关联、引导修订与本机分享实施计划

> **For agentic workers:** Use the approved scope below; independent implementation domains may use dispatching-parallel-agents. No commit, push, native account rollout, destructive account merge, or private-data upload is authorized by this plan.

**Goal:** 完成用户本轮 3 项正文、5 项批注，并让分享和账号管理在手机网页上可用。

**Architecture:** 复用现有 Web 账号槽、Supabase Auth、原生 dialog、SVG 和设计变量。分享由统一预览/适配服务收敛；内容在设备上生成，公开链接只用于应用本身。

**Tech Stack:** Vanilla ES modules, Supabase JS 2.119.0, Canvas, Web Share, existing export adapters, Node test runner + isolated Chrome.

**Spec:** 用户 2026-11-16 本轮正文与批注；用户已确认“不上传学习资料”的推荐分享范围，以及“关联登录方式但不自动合并已有账号、直接拖拽/手势裁剪头像”的方案。

## 逐项验收

| 原编号 | 要求 | 位置与验收 |
| --- | --- | --- |
| 正文 1 | 邮箱与 GitHub 可作为同一账号的登录方式 | 登录与安全展示身份；关联回跳 UUID 不变；冲突不合并；取消、过期、切换账号不串写 |
| 批注 1 | 自由切换引导步骤 | 步骤按钮可点击/键盘访问，当前步骤可见，刷新恢复，安装和主题状态保留 |
| 批注 2 | 删除“每一步，都可以跳过。” | 引导页实际渲染确认 |
| 批注 3 | 顶部退出改 SKIP 图标 | skipForward SVG + SKIP，tooltip 与可访问名称明确为跳过引导 |
| 批注 4 | 删除底部重复 SKIP | 底部仅返回与下一步/完成，不重复执行同一操作 |
| 批注 5 | 头像采用直接交互 | 圆形预览、拖拽、双指/滚轮缩放、按钮缩放、键盘调整；无参数滑条；512px WebP 与原安全校验保留 |
| 正文 2a | 手机网页首次引导 | 390/320px、触摸、深色、大字号、纵向滚动；不启用原生账号 |
| 正文 2b | 账号弹窗居中 | 完整应用中测量桌面和手机弹窗中心、溢出、焦点恢复 |
| 正文 3 | 全局适当区域分享 | 应用、时间表、学习报告、知识库选中文件、技能树共用分享预览；文件/图片/文字按能力复制、下载、系统分享；应用二维码指向原站 |

## Global Constraints

- 当前工作区有大量既有改动，保留全部非本轮内容；不建立新工作树，不提交/推送，不修改移动端账号接入。
- 本机学习数据不上传；无云端分享链接、邀请、追踪、公开知识库服务。微信/QQ 仅通过系统面板或保存后手动发送，不伪造直达 SDK 能力。
- 遵循 AGENTS.md：语义 SVG、中文错误、短文案、实际操作与实际渲染验收。
- 构建、缓存、截图与测试资料使用 E 盘 tmp。浏览器夹具关闭 knowledgeFilesystem 与 localDirectory，不碰正式学习资料。
- 关联已有身份冲突时保留两个账号；不得通过删除账号或管理员重写 auth.identities 实现关联。

## Tasks / ownership

- [x] T1 根代理：onboarding.mjs、onboarding-styles.mjs、account-view-styles.mjs 居中声明；onboarding-browser.test.mjs 与构建/发布集成。
- [x] T2 账号关联代理：account-manager.mjs、account-oauth.mjs、account-service-client.mjs、account-view.mjs、相关身份模块及专用测试。不要改 avatar editor 和通用 CSS；报告云配置需求给根代理。
- [x] T3 头像代理：account-avatar-editor.mjs、新建专用 avatar styles/crop helper、专用测试；不得改 account-view.mjs/account-view-styles.mjs。
- [x] T4 分享代理：share-* 新模块及 product-center/timetable/report/knowledge/skill-tree 的分享接入、专用测试；不得改账号或引导模块，不构建全局 bundle。
- [x] T5 根代理：独立代码复查、跨模块回归、截图验收、公开站点包及发布核对；云端关联验证使用测试账号或用户亲自授权，不改用户个人资料。

## Review focus

1. OAuth 回跳时用户已切换账号：仍保持发起身份边界，不激活/撤销错误会话。
2. 文件/图片准备异步完成时用户已关闭或切换分享项：不泄露旧预览，不误报分享成功。
3. 小屏软键盘/大字号/减少动画：弹窗可滚动，确认与退出可达。
4. 头像解码、拖拽、保存过程取消或换文件：不保存旧图，不修改真实用户头像作为测试。
5. 原有独立账号槽和本机资料保留；上传不属于分享流程；不把受控 SDK 测试冒充真实 GitHub 授权。

## Evidence / progress

- 2026-11-16：隔离完整应用已复现两项 RED：步骤按钮数量 0（预期 4）；账号安全弹窗 x=0,y=0,w=540,h=269.390625（视口 1280×844）。
- 初次浏览器运行受 CIM 进程查询权限限制，授权隔离测试后成功复现产品断言失败。
- T1 GREEN：`node --test tests/onboarding-browser.test.mjs` 6/6，通过真实插件安装、登录、主题保存、刷新恢复与桌面/手机居中验证；`node scripts/build-workspace.mjs` 成功。截图 `tmp/onboarding-review-mobile.png`、`tmp/account-dialog-centered-{1280,390,320}.png`；已目视检查手机引导和弹窗。居中测量使用排除滚动条的 `documentElement.clientWidth`。
- 2026-11-17 收尾：本轮 133 项专项及 11 项真实云端临时账号验收通过；修复分享文件加载、保存 MIME、关闭竞态、深色对比度和报告导出布局。经用户明确批准后发布 402 个文件到原 `mindstellar.pages.dev`，Cloudflare 成功，23 项公开资源 HTTP 200 且 SHA-256 与最终 ZIP 一致。逐项证据、实际测试边界和发布哈希见 `docs/web-account-sharing-2026-11-17-acceptance.md`。临时云端验收函数已恢复 JWT 校验和 404，保留原 3 个用户，QA 用户为 0。
