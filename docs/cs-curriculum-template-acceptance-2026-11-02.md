# 课程技能树模板验收（2026-11-02）

本次在当前 checkout 完成用户批准的“完整地图＋推荐路线”。没有自动应用到个人技能树，没有操作个人浏览器存储，没有刷新个人页面；没有提交、推送或更新桌面／APK。

## 逐项闭环

| 用户要求 | 完成结果 | 证据 |
|---|---|---|
| 移除当前苍白简陋模板 | 内置目录移除 builtin-learning；保留已经实例化的个人树和保存过的个人模板。旧 UI 回归使用独立合成测试模板，不保留产品隐藏后门。 | 课程浏览器测试确认选择器只有两份内置模板，旧模板入口不存在；既有 UI 回归通过。 |
| 读取分析 OSSU，并制作独立模板 | 64节点、15领域、20路线；含63个课程／项目方向及1个综合项目成果节点。区分核心、选修、安全二选一及项目方向。 | [来源与规则](cs-curriculum-template-sources.md)、对应静态课程模块；完整图可实例化，无环且存在可开始节点。 |
| 读取分析 CS 自学指南，并制作独立模板 | 读取课程导航、规划及114篇课程页；114节点、24领域、31路线。保留同领域替代选项，提供基础主线与系统、算法、AI、图形、应用、安全路线。 | 来源文档；每课程含原名称、中文实践目标、工时依据、来源与先修说明。明确课程依赖落为连线。 |
| 作为示例、参考并开箱即用 | 默认显示简短简介与数量；来源和完整课程说明按需展开。应用后定位推荐路线首个课程，资源可点击。支持保存个人模板、重开和完整备份恢复，资料不丢失。追加两份模板保留原节点、笔记、学习分配和 SP。 | [最终浏览器日志](qa/cs-curriculum-2026-11-02/final-browser.log)，3/3；包含实际 UI 恢复与真实宿主持久化。 |
| 延续现有 UI 与数据安全要求 | 保持 SVG 图标、主题、字号和现有组件。移除模板弹窗重复取消入口，长阶段说明折叠；路线只显示相关目标节点及当前选中节点的入边。追加时整组平移避免覆盖原图。 | 两模板各6场景的 [OSSU矩阵](qa/cs-curriculum-2026-11-02/builtin-ossu-cs-matrix.json)、[CS自学指南矩阵](qa/cs-curriculum-2026-11-02/builtin-csdiy-cs-matrix.json)；无横向溢出，资料及说明可展开。 |

## 最终测试与产物

- **关联回归：149/149，0失败，0取消，0跳过，退出码0。** 18个测试文件，包含原旧数据兼容与恢复关联范围、新课程单测、现有技能树 UI 与图布局。原始完整日志：[final-related.log](qa/cs-curriculum-2026-11-02/final-related.log)。
- **课程浏览器：3/3，退出码0。** 两份模板各自走正常插件入口，模拟存储失败不改变原数据，恢复存储后重试、保存个人模板、刷新重开、实际备份恢复均通过；第三项把两份课程追加至已有合成个人树，验证记录及ID保留。所有浏览器为独立临时 Chrome profile。
- **三个正式 bundle 与当前源码重建字节一致。** HTML及三个 bundle 在 [本地服务](http://127.0.0.1:18765/) 返回200、no-store，SHA256与磁盘匹配：[artifact-check.json](qa/cs-curriculum-2026-11-02/artifact-check.json)。包含学习工作区、备份导入所在的课表导入以及课表管理产物，防止不同入口使用旧校验。
- **截图已目视检查：** [模板选择](qa/cs-curriculum-2026-11-02/builtin-ossu-cs-chooser.png)、[OSSU桌面](qa/cs-curriculum-2026-11-02/builtin-ossu-cs-desktop-light.png)、[窄屏深色](qa/cs-curriculum-2026-11-02/builtin-csdiy-cs-narrow-dark.png)、[窄屏大字号](qa/cs-curriculum-2026-11-02/builtin-csdiy-cs-narrow-large.png)。完整矩阵覆盖1280/390px、浅/深色、14/21字号。

关联回归命令：

```powershell
node --test --test-concurrency=1 web/tests/skill-tree-curriculum.test.mjs web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs web/tests/skill-tree-backup.test.mjs web/tests/skill-tree-legacy-compat.test.mjs web/tests/reminders-undated.test.mjs web/tests/reminders-backup.test.mjs web/tests/reminders-domain.test.mjs web/tests/data-recovery-compat.test.mjs web/tests/legacy-recovery-browser.test.mjs web/tests/reminders-undated-browser.test.mjs web/tests/data-management.test.mjs web/tests/skill-tree-startup-browser.test.mjs web/tests/reminders-important-inline-browser.test.mjs web/tests/skill-tree-host-browser.test.mjs web/tests/timetable-importers.test.mjs web/tests/skill-tree-ui-browser.test.mjs web/tests/skill-tree-graph-layout-browser.test.mjs
node --test --test-concurrency=1 web/tests/skill-tree-curriculum-browser.test.mjs
```

## 独立复核与修正

独立只读审查发现并确认关闭：

1. EE120遗漏CS61A、CS70，Data100遗漏CS61A先修连线。新增失败断言后补齐；图外Data8与学科能力条件继续保留文字。
2. CMU15-445直接链接初选Fall2019，上游已说明旧版作业损坏。新增失败断言后改为同页Spring2023入口，并保留指南来源；另选用已读来源中的DDCA2023、李宏毅2025和MIT6.1810常驻入口。

复核确认上述两项已关闭；5项课程纯测试通过，未发现新的明显阻断。折叠没有删除说明内容；路线筛选没有修改依赖数据。

## 过程中的失败与验收边界

- 最初课程单测3/3失败，实际暴露旧模板、资料丢失、追加重叠；实现后通过。后续两个复核问题也分别取得RED→GREEN。
- 一项旧测试要求追加模板仍使用绝对原坐标，与避免重叠的新行为冲突；更新为验证整组平移及相对布局不变，原图坐标保留。
- 首次浏览器尝试被沙箱目录权限阻止；授权隔离执行后曾因测试脚本全局变量重名失败，改为局部作用域。中途一次Chrome清理钩子出现空JSON导致该次11/12，未作为通过证据；最终两组测试及清理均退出0。没有为此修改已有浏览器生命周期辅助模块。
- 直接构建遇Windows映射占用，使用相同esbuild参数内存构建、临时文件原子替换，并重新对源码产物及HTTP字节核验。验收脚本初用fetch取得403，改用项目已有node:http只读方式后四项静态资源全部200。
- 未运行全仓库全套测试，不把限定回归外推为所有功能通过。第三方课堂的收费、注册、视频或自动评测可用性未逐项测试；来源时长是规划估计，不能替代实际完成课程作业或能力验证。

本轮用户要求无剩余实现项。当前已打开的个人页面仍可能运行旧内存代码，由用户自行刷新后从“技能树 → 模板”选择使用。
