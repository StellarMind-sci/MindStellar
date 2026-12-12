# 旧数据兼容与备份恢复验收（2026-11-01）

本次在现有 checkout 完成限定 HTML／本地网址修复，保留原有修改。最终 15 个关联测试文件 **133/133 通过，0 失败，退出码 0**。未写入个人浏览器数据、未刷新个人页面、未更新桌面启动器／成品／APK，未提交或推送。

## 当前数据与诊断边界

用户在本轮明确确认：页面一直打开、顶栏 **58 SP**。工具未连接个人 Edge 的内存会话，不把诊断文件冒充实时内存。原始诊断副本只读，修复前后 SHA256 均为 `f1a37d1beb882ff39a5366da2e861c573745e4bd92e7d53219245d28d01606fb`，没有把它直接导入或覆盖个人数据。

诊断副本仅用于本地只读内存演练：导出、分享、每日副本、恢复及迁移后完整备份校验均通过；没有写出个人数据文件。正式测试和浏览器使用独立合成样本，实际 JSON 产物也只含脱敏数据。

## 原编号与要求闭环

| 原编号 / 要求 | 实现及证据 |
|---|---|
| 1 / A、B：旧树误判 | `classifySkillTreeData` 区分无树、受支持旧定义、合法新版及未知损坏。service、迁移、backup 共用分类，未放宽新版白名单。资源元素、重复／空前置和溢出坐标在入口拒绝，避免导入后迁移必失败。 |
| 2 / C：重要事件日期 | 两个编辑入口允许有名称、日期为空；空日期不触发日期提醒。非空非法日历日期仍拒绝，并提示重新选择或清空设为待定。保存、重开、备份往返保留记录和原 ID。 |
| 3 / D、E：备份恢复阻断 | 正常导出、分享、自动副本继续严格校验，受支持旧树与待定日期均可通过。有效恢复目标先校验；异常当前状态先原样保存为明确标记的原始保护副本，保存失败不替换。原始副本只可导出排查，导入器明确拒绝直接恢复，UI不提供误导性恢复按钮。 |
| 4 / B：定义与历史保留 | 存储自定义定义优先；按历史进度、session 引用及递归前置从内置旧树补齐定义，保留名称、目标、资料、笔记、投入、历史和 ID。补齐的历史节点归档以避免自动激活，同时保留可证明的旧资格。原旧树、内置来源及进度另存迁移保护快照。重复迁移不改变 SP／账本／成长；持久化失败不改变原数据，恢复存储后 UI 重试成功。 |
| 5 / E：名称与错误恢复 | 指定备份说明和错误文案统一“重要事件”，`keyDates`、`important-day` 保持不变。保护副本存储失败及并发冲突提供可执行指引；恢复不要求删除事件或编造日期。 |

另复现并修复保护副本保存后的并发覆盖：真实宿主写入队列在替换前比较 `expectedState`；期间新增修改时拒绝恢复，保留较新数据并提示重新预览。RED 为余额被覆盖成12，GREEN保留58及并发新增任务。

## 真实旧副本的只读演练

9 个自定义节点、46 条旧进度全部保留；补齐 session 引用与递归前置后为 **81 个节点**，并非简单回退至默认92节点。缺失定义修复项为0，已有历史节点没有被降为零目标。SP仍58，原 `spHistory`、`sessions`、`skillProgress` 和两条待定事件均保持一致。

其中72个补齐历史／依赖节点归档，另3个没有旧解锁标记的自定义挑战节点保守归档，共75个归档。此选择用于防止未经操作自动开放成长，不将其误标为缺失定义；原定义、目标和旧资格仍保留，未将历史节点自动放回活动图。

## 验证证据

- 最终日志：[final-focused.log](../.superpowers/compat-recovery-2026-10-31/final-focused.log)，133/133。
- 首次旧 bundle 的真实 UI 失败：[legacy-browser-red.log](../.superpowers/compat-recovery-2026-10-31/legacy-browser-red.log)；恢复链路 RED：[recovery-red.log](../.superpowers/compat-recovery-2026-10-31/recovery-red.log)；并发覆盖 RED：[restore-race-red.log](../.superpowers/compat-recovery-2026-10-31/restore-race-red.log)。
- 隔离浏览器在加载前预置9个自定义节点、46条内置旧节点历史，走设置→插件→技能树正常入口；覆盖迁移、刷新幂等、真实存储失败后重试、异常当前数据的正常导入恢复。
- [六场景矩阵](../.superpowers/compat-recovery-2026-10-31/legacy-ui-matrix.json)：1280px／390px、浅／深色、14／21字号；检查实际详情边界、无横向溢出，并目视截图。
- [桌面](../.superpowers/compat-recovery-2026-10-31/legacy-desktop-light.png)、[窄屏深色](../.superpowers/compat-recovery-2026-10-31/legacy-narrow-dark.png)、[窄屏大字号](../.superpowers/compat-recovery-2026-10-31/legacy-narrow-large.png)、[原始保护副本](../.superpowers/compat-recovery-2026-10-31/raw-protection-narrow.png)。
- [浏览器实际下载文件](../.superpowers/compat-recovery-2026-10-31/browser-downloads/mindstellar-backup-2026-11-01.json)及 `generated-backups/` 内合成文件均重新读取校验，核对记录与ID；分享测试使用文件桥边界，未向第三方实际发送。

## 构建与本地入口

学习工作区 bundle 通过 `npm run build:workspace --prefix web` 构建。首次完整构建遇到未变化课表管理产物的 Windows 文件映射占用；保留失败日志后，用项目相同 esbuild 参数在内存生成，逐字节比较，跳过完全相同文件，仅原子替换变化的导入 bundle。最终构建日志为 `build-workspace-final.log`、`build-imports-final.log`。

[本地网址](http://127.0.0.1:18765/)的 HTML、学习工作区及课表导入 bundle 已逐一与磁盘 SHA256 比对一致，响应均 `no-store`：[产物核对](../.superpowers/compat-recovery-2026-10-31/served-artifacts.json)。无需更新桌面入口。

## 保留的失败记录与范围

跨会话浏览器测试曾超时中断，未作为有效RED；重跑后取得实际业务断言RED。首轮浏览器矩阵因测试脚本重复声明变量失败，修正测试后通过最终完整限定回归。以上日志均保留。未运行全仓库全套测试，不将133项限定通过扩展为全项目无失败；未在个人浏览器执行迁移、恢复或写入。

## 收尾证据核验（2026-11-01）

本次仅核对既有报告、执行日志、独立复核结论及当前文件哈希，未重跑关联回归、未修改功能代码。原编号1–5的实现已完成；剩余工作为补录证据与检查验收记录，现归入本节。

- 最终回归日志实际记录133项测试、133通过、0失败、0取消、0跳过；顶层125项加嵌套测试合计133项。对应执行记录退出码为0，不把顶层数量误报为遗漏。
- 当前重新计算[最终清单](../.superpowers/compat-recovery-2026-10-31/final-source-hashes.json)中的10个源文件及构建产物SHA256，全部一致。
- 当前重新计算原始诊断文件SHA256，仍为 `f1a37d1beb882ff39a5366da2e861c573745e4bd92e7d53219245d28d01606fb`。
- 只读内存演练执行记录（2026-11-01 00:30，Asia/Tokyo）退出码0：9个自定义节点、46条历史、81个迁移后节点、75个归档节点、0个待修复项、2条待定事件、58 SP；导出／分享／自动副本／恢复、迁移后完整备份校验、重复执行不变及原文件不变均为true。文件桥及存储均为内存替身，未写出个人数据。
- 独立复核关闭记录（2026-11-01 00:36，Asia/Tokyo）：旧resources已复用正式外链校验，非法元素、空／重复前置标识及坐标溢出在分类阶段拒绝；expectedState在写入队列内替换前比较，后续异步阶段保留快照检查。复核未发现新的明显覆盖漏洞，未把该只读审查冒充全套测试。

| 原编号 | 对应验证入口（均在最终关联回归内） |
|---|---|
| 1 / A、B | `skill-tree-legacy-compat.test.mjs`、`skill-tree-domain.test.mjs`、`skill-tree-service.test.mjs`、`skill-tree-backup.test.mjs`、`skill-tree-startup-browser.test.mjs` |
| 2 / C | `reminders-undated.test.mjs`、`reminders-undated-browser.test.mjs`、`reminders-backup.test.mjs`、`reminders-domain.test.mjs`、`reminders-important-inline-browser.test.mjs` |
| 3 / D、E | `data-recovery-compat.test.mjs`、`data-management.test.mjs`、`legacy-recovery-browser.test.mjs`、`skill-tree-host-browser.test.mjs`、`timetable-importers.test.mjs` |
| 4 / B | `skill-tree-legacy-compat.test.mjs`、`legacy-recovery-browser.test.mjs`及上述真实旧副本只读演练 |
| 5 / E | `reminders-undated.test.mjs`、`data-recovery-compat.test.mjs`、`legacy-recovery-browser.test.mjs` |

以上测试文件均位于 `web/tests/`。本次限定修复没有剩余功能实现项。个人浏览器中的实际迁移／恢复、桌面或APK发布不属于此次已验证结果，也不在收尾时自动执行。
