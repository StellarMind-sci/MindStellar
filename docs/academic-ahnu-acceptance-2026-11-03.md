# 安徽师范大学网页课表导入验收

日期：2026-11-03（Asia/Tokyo）。本轮交付首校网页链路；保留其他未提交改动，不提交、推送或同步其他平台。

## 结论与证据等级

| 等级 | 本轮结果 |
| --- | --- |
| 已实现 | 学校配置/采集/解析/作息分离，标准校验，预览逐条纠正，来源快照，去重与调课差异，人工修改和删除保护，取消与保存失败回滚，文件兜底 |
| 样本测试通过 | 61 项回归，61 通过、0 失败；脱敏 29 条排课展开为 312 次并对照独立明细；覆盖预览日期/学期草稿和作息纠正 |
| 真实学校验证通过 | Windows + Chrome 156、本机 HTTP 知星页面：用户加载扩展并点击读取 → 实际回传 → 预览 → 保存 → 刷新重开；29 条排课、16 个课程组、312 次课程，7 类字段逐项一致 |
| 待验证 | Edge 实机、本地 file:// 扩展回传、其他校区/学期、其他学校；桌面与手机独立教务窗口按后续独立交付推进 |

真实链路证据：[结构化验收记录](qa/2026-11-03-academic-live-verification.json)。回归日志：[61 项测试](qa/2026-11-03-academic-regression.log)。

## 按用户原编号闭环

| 原编号 | 实现位置与结果 | 验证及边界 |
| --- | --- | --- |
| 1. 适配器机制 | `schools.mjs` 管理准确来源、版本、范围与状态；`collect-eams.mjs` 负责通用采集；`academic-adapters.mjs` 转换标准模型；`periods.mjs` 处理作息 | 学校匹配测试拒绝相似恶意域名和错误路由；当前只有安徽师大此路由标为真实网页链路已验证 |
| 2. 一个真实学校 | 安徽师范大学本科生课表，已观察花津校区、2026-2027-1 学期；读取用户登录会话中的固定同源 GET | 2026-11-02 已观察登录失效与用户重新登录后的恢复；2026-11-03 实际安装扩展回传成功。未读取密码或导出 Cookie |
| 3. 统一数据 | 所有输入进入已有标准模型；精确保留周次、同格多课、地点差异，非连续节次拆分；未知字段留空并提示核对 | 29 条排课与独立 312 次明细对应；真实保存结果的课程名、教师、星期、周次、起止时间、地点逐项比较一致；第一教学周 2026-08-31，13 节作息 |
| 4. 导入闭环 | 复用导入中心；来源及 `importSources` 快照保存在计划中；展示增改删、保护人工编辑与删除；可纠正课程、日期和作息 | 实际回传预览前后课表状态不变；保存重开一致；再次从真实扩展读取和回传为新增 0/更新 0/删除 0/未变 16，29 条卡片 ID 和内容均不变。模拟调课、人工保护、取消及存储失败恢复通过 |
| 5. 平台接入 | 网页复用 MV3 教务助手，学校页只执行受限读取；知星接收页仍需用户确认保存 | Chrome 工具栏实际触发及回传已验收；本机 HTTP 实机通过。本地文件导入浏览器测试通过，但 file:// 扩展权限链路与 Edge 未实测。桌面和手机未同时铺开 |
| 6. 兜底与维护 | 保留 Excel、HTML、PDF、备份、AI JSON；新增脱敏样本、独立明细、贡献说明和诊断步骤 | 文件导入回归通过；AI 输出仍需标准校验和预览确认。新增同系统学校主要增加配置/样本。未复制外部开源适配代码 |

贡献与诊断：[适配贡献说明](academic-adapter-contributing.md)、[助手安装及故障恢复](../web/academic-bridge/README.md)。

## 本轮修复的回归问题

- 预览中保存单条课程时，保留已输入的学期名称、第一周日期、节次映射和核对状态。
- 修正后的作息写入计划；由作息纠正影响的课程作为人工纠正保护，重复导入不回退。
- 外观设置的文件监听器仅清理主题和字体输入框，避免误清空 PDF、备份等导入文件。
- 确认勾选框与文字对齐；操作按钮采用两列布局，检查浅色桌面和深色窄屏实际渲染。

## 测试记录

在 `web` 下执行：

```powershell
npm run build:imports
node --test --test-concurrency=1 tests/academic-adapters.test.mjs tests/academic-sync.test.mjs tests/academic-browser.test.mjs tests/import-center.test.mjs tests/import-center-browser.test.mjs tests/import-pdf-regression.test.mjs tests/import-policy.test.mjs tests/import-runtime-contract.test.mjs tests/timetable-codec.test.mjs tests/timetable-importers.test.mjs tests/timetable-workspace.test.mjs tests/timetable-formal-browser.test.mjs
```

结果：61 tests，61 pass，0 fail，0 skipped。首轮因终端运行时限中断，未当作通过；延长命令时限后的完整运行退出码为 0。

另外使用当前会话的真实采集文件执行 `AHNU_LIVE=1 node --test tests/academic-browser.test.mjs`，1/1 通过。该文件只保留本地，未作为公开样本提交。实际扩展另行验证，未用模拟消息替代。

真实学校本次没有人为调课；增、改、删和失败恢复测试使用脱敏样本或真实采集副本，不向学校写入测试数据。调课测试通过不等同于已观察学校真实调课事件。

## 渲染证据

- [1280×900 浅色桌面预览](qa/2026-11-03-academic-preview-desktop.png)
- [390×844 深色窄屏课程预览](qa/2026-11-03-academic-preview-narrow-dark.png)
- [390×844 深色窄屏确认操作](qa/2026-11-03-academic-actions-narrow-dark.png)

窄屏表格在自身容器内横向滚动，页面无横向溢出；操作按钮和核对项可见。图像来自脱敏样本测试。
