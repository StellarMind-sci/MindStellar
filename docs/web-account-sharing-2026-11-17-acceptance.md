# 网页账号关联、引导与分享验收

状态：已于 2026-11-17 发布到原站 `https://mindstellar.pages.dev/`，Cloudflare 显示成功，23 项线上关键资源均与最终 ZIP 字节哈希一致。仅更新 Web，不涉及原生账号发布、Git 提交或推送。

## 原需求对应

| 用户原编号 | 处理结果 | 验证证据 |
| --- | --- | --- |
| 正文 1 | 登录与安全展示已关联邮箱/GitHub；支持同一 UUID 关联 GitHub、验证后更换/设置邮箱；已有身份冲突保留双方账号，不自动合并。OAuth 回跳检查发起账号与会话代次，取消/切换账号后拒绝过期回跳。 | `account-identity-oauth`、`account-identity-manager`、`account-identity-browser`；云端临时账号验证 GitHub 关联接口、新旧邮箱两阶段确认及 UUID 不变。 |
| 正文 2 | 手机 Web 引导适配 390/320px；账号弹窗居中并可滚动，关闭恢复焦点。 | `onboarding-browser`、`account-view-browser`、`account-avatar-integrated-browser`：真实完整页面桌面/窄屏/深色/20px 字号测量与操作。 |
| 正文 3 | 应用、时间表、学习报告、知识库选中文件、当前技能树共用分享预览。文字/文件/图片按类型复制、保存或系统分享；应用链接与二维码指向原站。学习资料在本机生成。微信/QQ 使用系统面板或保存后手动发送。 | `share-service`、`share-browser`、`share-picker-browser`、`share-review-fixes` 和 `share-integrated-browser`。二维码由实际渲染图像解码核对；文件内容逐字检查，不包含未选内容或其他技能树。 |
| 批注 1 | 四个引导步骤可直接点击；支持键盘、当前步骤标记和刷新恢复。 | 步骤按钮从 RED（0 个）到 GREEN（4 个）；真实插件安装、登录和主题状态保留。 |
| 批注 2 | 删除“每一步，都可以跳过。” | 实际引导渲染检查。 |
| 批注 3 | 顶部退出改为 skipForward SVG 和 SKIP，提供“跳过引导”可访问名称及提示。 | 桌面/手机引导操作。 |
| 批注 4 | 删除底部重复 SKIP，保留返回和下一步/完成。 | 各步骤实际导航及最终完成状态。 |
| 批注 5 | 圆形头像裁剪支持拖动、双指、滚轮、缩放按钮及键盘；移除参数滑条。保存 512px WebP，并保留格式、尺寸与元数据校验。 | `account-avatar-direct-browser`、完整应用选择/缩放/保存/刷新恢复；一轮保存仅一次上传；取消、换图及异步编码竞态有覆盖。 |

## 本轮验证

- Node 专项：112/112 通过，日志 `tmp/account-sharing-unit-tests.txt`。
- 隔离真实 Chrome 专项：19/19 通过，日志 `tmp/account-sharing-browser-tests.txt`。测试使用临时浏览器资料，并关闭本机知识库和本机目录连接。
- 独立分享复审：8/8 通过；独立身份关联复审：10/10 通过。这些与上述专项有重叠，不累计为额外总数。
- 五入口整合测试：1/1 通过，日志 `tmp/account-sharing-integrated-test.txt`。使用真实已构建插件和导出器，检查文件内容、实际 PNG 解码与像素、报告克隆布局和原页面状态；实际导出 `tmp/share-report-export.png` 已目视确认，学习日志正文完整且在卡片内。
- 旧发布升级测试：1/1 通过，日志 `tmp/account-sharing-upgrade-test.txt`。读取上一正式发布 ZIP 的四个真实插件包，放入隔离浏览器缓存后刷新，验证自动更新到当前版本、学习记录和积分不变、知识库及技能树可打开。
- 以上本轮专项共 133 项通过（112 Node + 19 浏览器回归 + 1 五入口整合 + 1 升级）。
- 本轮未重跑全仓库套件。此前报告分析相关 3 个失败在旧发布 ZIP 中同样复现；本记录不声称全仓库通过。

## 审查与整合中修复的问题

1. 安全邮箱变更的原邮箱验证码必须配原邮箱提交；新邮箱验证后清空输入，再提示原邮箱验证码。重发重置验证阶段。
2. 未打开的本机文件先读取再分享；冻结选中文件、文件名、草稿及批注；读取期间路径变化则终止。
3. `showSaveFilePicker` 的 MIME accept key 去掉 charset 参数；实际 Blob 内容和类型保留。真实 Chrome 由 TypeError 转为正常取消结果。
4. 弹窗关闭或格式切换后，延迟 Base64 编码不得调用原生分享；真实 Chrome 延迟读取测试由调用 1 次转为 0 次。
5. 报告 PNG 导出在 html2canvas 私有克隆中将现代 CSS 颜色转换为 RGBA，包含文本描边和伪元素；并将原生折叠详情转换为普通块，完整展示报告详情，避免文字错位。预览范围明确“含折叠详情”；实际页面主题及折叠状态不变。
6. 知识库 iframe 的深色文字预览背景采用其现有背景变量，修复白底白字，并检查实际对比度。

## 云端验收和限制

2026-11-17，经用户明确授权，临时替换 `kizoeudcpkfwyjtgicfn` 项目的 `account-acceptance` 函数。入口只接受现有 Vault 维护凭据，不接受外部指定账号；仅处理本次创建的随机 QA 账号。

- 11/11 通过：真实 Auth 登录、GitHub 关联授权 URL、新邮箱确认后不发完整会话且保留旧邮箱、旧邮箱确认后 UUID 不变、新邮箱可登录、旧邮箱不能登录、重复验证码被拒绝。
- 实际验证表明 Manual Linking 已启用，Secure Email Change 保持生效。
- 临时账号已删除；原有账号总数仍为 3，QA 账号为 0。
- 验收后立即恢复 `account-acceptance` v7：`verify_jwt=true`，处理逻辑仅返回 404。原账号服务和用户资料没有更改。
- 原始返回记录：`tmp/account-link-live-evidence.json`，请求 ID 1712。
- 验证码由 Auth 管理接口生成，本轮没有测试邮箱变更邮件的实际 SMTP 投递；GitHub 验证到授权 URL，未替用户接受 GitHub 关联授权。实际微信/QQ 接收和物理手机操作尚未实测。

## 发布记录

- 已生成最终公开包，共 402 个文件：`tmp/mindstellar-account-sharing-2026-11-17.zip`，23,561,787 字节，SHA-256 `59941e9dd6fd74226fc3f6bb8e54a77850cce9453854def86448ae2002e8a5c1`。
- 仅停用账号入口的应急包：`tmp/mindstellar-account-sharing-emergency-2026-11-17.zip`，SHA-256 `10f623d76cb3f00825937f9e097cf7b2be0d051aec5d29e0580667115dbf6430`。它保留当前兼容的本机账号槽和学习资料格式。
- 与上一正式 GitHub 登录发布 ZIP 比较：新增 6 个模块、更新 22 个相关模块/插件/运行包、删除 0 个文件。详见 `tmp/account-sharing-release-diff.json`；未包含测试资料、服务器、凭据或用户备份。
- 用户明确批准此次原站生产部署后，402/402 个资源上传完成并执行“保存并部署”；Cloudflare 显示“成功！您的站点已构建并部署到 https://mindstellar.pages.dev”。截图 `tmp/account-sharing-deployed.jpg`。
- `node tmp/verify-account-sharing-publication.mjs`：23/23 资源 HTTP 200 且 SHA-256 与最终 ZIP 一致，涵盖主程序、时间表运行包、账号/头像/引导/分享模块、插件目录、四个插件包及公共账号配置。记录 `tmp/account-sharing-publication-evidence.json`。首次受限网络请求超时，授权公开只读网络校验后成功。
- 原站浏览器刷新后，账号管理实际显示“登录与安全”、邮箱“已验证”及 GitHub“已关联”；当前账号 UUID 与发布前相同，原有三条本机账号记录保留。本轮只查看既有账号状态，没有修改个人邮箱、头像、密码或绑定关系。截图 `tmp/account-sharing-live-account.jpg`。

## 可复现的整合命令

在仓库根目录运行；Windows 浏览器测试需要允许 CIM 查询和关闭其自身临时 Chrome 进程。

```powershell
$env:TEMP = 'E:\Projects\知星MindStellar\tmp'
$env:TMP = $env:TEMP
node --test --test-concurrency=1 web/tests/share-integrated-browser.test.mjs web/tests/share-release-upgrade-browser.test.mjs
```

升级验收读取 `tmp/mindstellar-github-login-2026-11-16.zip`；缺失该历史发布包时会明确跳过，不能据此声称升级验收通过。本次已使用该包运行且无跳过。

## 参考

- [Supabase 身份关联](https://supabase.com/docs/reference/javascript/auth-linkidentity)
- [Supabase 邮箱变更验证码生成](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)

