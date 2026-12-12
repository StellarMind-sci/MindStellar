# 账号与学习热力图验收（注释 2、3、4、9）

## 对应结果

- **2 账号布局**：资料、登录方式、本机账号分组为一致的卡片；头像与昵称成为页首重点，长 UUID 默认显示短标识、悬停可见全文并保留完整复制；昵称显示当前值。邮箱与 GitHub 使用一致的图标、身份描述和操作列。
- **3 个人资料热力图**：新增近一年 365 天、53 周 × 7 行的真实活动投影；学习分钟和已完成任务决定方格强度，提供月份、活跃天数、学习分钟汇总及逐日详情。鼠标、触屏点击和方向键均可查看日期。
- **4 报告热力图**：报告与个人页复用 `learning-heatmap.mjs` 的投影、渲染和样式；均读取现有学习状态，不另存统计副本。`mindstellar-state-changed` 后两处即时更新，空数据保持空白，不补造历史活动。Android 仅同步报告模块及共享热力图，保留该端原有差异，不添加账号页面。
- **9 登录方式管理**：邮箱与 GitHub 在统一列表提供更换/关联与解绑。邮箱更换沿用已实现的邮箱验证码流程，旧地址在验证完成前保留。GitHub 更换需有其他已验证登录方式，确认后解绑旧身份再启动新授权；若取消新授权，仍可通过备用方式登录。新 provider 的已关联身份可用同一行结构及解绑保护，尚未接入的 provider 不显示虚假的更换能力。

## 身份安全边界

解绑使用真实 Supabase SDK `unlinkIdentity`，不是删除前端列表。操作前重新获取服务端用户及 identities，校验 owner、当前账号、会话 epoch 和剩余可用登录方式，并在本机共享账号锁内执行。拒绝未知身份、跨账号身份、最后一种登录方式，以及只剩未验证邮箱的 OAuth 解绑。SDK 错误使用中文恢复提示，不暴露原始异常。成功后重新获取资料与身份列表并更新本机账号索引。人工确认弹窗之后才调用解绑；按钮禁用同时体现最后登录方式限制。

本任务的身份操作全部使用隔离测试夹具，没有对用户真实账号执行关联、解绑、更换或注销，也没有改生产 Auth 设置。当前 Supabase 行为参考官方文档及服务端身份删除实现：

- https://supabase.com/docs/reference/javascript/auth-unlinkidentity
- https://github.com/supabase/auth/blob/master/internal/api/identity.go

## 数据口径

仅使用保存的 `sessions`（focus/custom/free 且 durationSec > 0）与已完成并有 completedAt 的 `tasks`。统计日使用本地日历，与现有报告按开始日期归集学习分钟的口径一致；排除休息、无效/负时长、未来和一年以前记录。时长分级为 >0、25、60、120 分钟，只有已完成任务的日期为最低活跃级别。不是跨设备活动同步；这里是同一份本机学习状态在两处界面保持一致，沿用账号页已经说明的本机资料共享语义。

## 实际验证

```powershell
node --test web/tests/learning-heatmap.test.mjs web/tests/account-identity-manager.test.mjs web/tests/account-manager.test.mjs
node --test --test-name-pattern='KPI and section icons|profile and report' web/tests/report-experience.test.mjs web/tests/account-heatmap-browser.test.mjs
```

第一组 **50/50 通过**；第二组 **2/2 通过**。Chrome 测试实际检查：个人页/报告同日方格初始一致，追加保存记录并发出状态事件后同步增强；解绑确认前不调用接口、确认后更新列表、只剩邮箱时禁用解绑；1280/390px及320px深色20px字体无页面横向溢出。热力图保留自身横向滚动，完整年度不压缩成难以点击的微小方格。

另外原 `account-view-browser.test.mjs` 通过，昵称草稿/焦点、密码表单、注销确认和头像编辑回归正常。报告新增依赖后，相关测试使用 esbuild 内存 bundle，未写出应用构建产物。

扩展回归共 30 项初次 26 通过、4 失败；热力图标题图标问题已修复并定向通过。其余 3 项已闭环：报告红笔从灰字和绿色背景恢复为主题红色（`--danger`），并覆盖浅色、深色实际渲染；顾问交接测试改为 esbuild 打包真实入口及递归依赖，避免手工替换 blob 导入遗漏 `skill-tree-projections.mjs`。重新运行 `node --test web/tests/ai-report-analysis.test.mjs`，**13/13 通过，0 失败，exit 0**，包括尚未返回的顾问请求期间真实指针缩放和取消。

实际渲染截图：`tmp/account-heatmap-1280.png`、`tmp/account-heatmap-390.png`、`tmp/account-heatmap-dark-320.png`。本子任务未直接修改生成 bundle、构建 APK、部署、提交或推送；后续 Web 与 Android 构建由主任务统一执行并报告。
