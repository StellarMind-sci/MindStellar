# Task2 independent review — /root/skill_tree_ui_review

Spec compliance: FAIL. Task quality: Needs fixes. No Critical.

## Important findings (verbatim)

1. **[P1] 无关编辑会静默删除归档关系，并可能永久开放后继能力。**
   `web/modules/skill-tree-ui.mjs:23,39–41,50–51`：`nodes()` 排除归档节点和归档领域中的节点，前置表单及路线顺序表单仅展示这个集合，保存却用它重建完整的 `prerequisites` / `nodeIds`。例如 B 尚未解锁且依赖 A，归档 A 后，仅编辑 B 的笔记并保存，就会提交空前置；B 随后可以获得持久学习资格。重命名路线也会移除其归档成员。归档领域中的节点从管理入口编辑时，还会因领域选项被过滤而意外取消原领域关联。
   应保留并显示既有失效关系；只有用户明确修改关系时才删除。增加“归档前置→编辑其他字段→恢复”和“含归档成员路线→仅改名”的行为测试。

2. **[P2] 版本冲突留下不可再次提交的草稿。**
   `web/modules/skill-tree-ui.mjs:29,34,38,110`：对话框的 `capturedRevision` 不可更新，设置表单的版本也只在成功后更新。发生一次无关服务更新后，用户持续点击保存会一直携带旧版本；界面没有重新读取、比较冲突或保留输入后重试的操作。关闭重开虽能获得新版本，却会丢掉草稿。
   这满足“拒绝覆盖”，但未满足设计第 8 节“保留草稿/操作意图并可重新读取”。应提供明确的刷新/解决冲突流程，保存用户输入并重新确认最新影响；不能直接自动提升版本覆盖最新数据。现有测试只验证冲突后输入仍在，未验证可恢复完成保存。

3. **[P2] 重绘删除当前焦点，键盘移动无法连续操作。**
   `web/modules/skill-tree-graph.mjs:14,18` 与 `web/modules/skill-tree-ui.mjs:98,113`：方向键触发服务更新后，订阅立即通过 `host.innerHTML` 替换所有节点按钮，没有恢复焦点。第一次移动完成后，后续方向键不再作用于该节点。Enter/Space 打开详情同样重绘并删除被聚焦按钮，且没有把焦点移入详情。
   应按稳定节点 ID 恢复焦点，或者保留节点 DOM；打开/关闭详情时明确安排焦点。增加真实键盘连续两次移动，以及打开详情后继续 Tab 操作的验证。当前测试仅验证 Enter 后详情可见，未覆盖焦点延续。

## Minor findings

- **[P3] 新文件将复杂逻辑压成超长单行，增加维护难度。** `web/modules/skill-tree-ui.mjs:46,90,104,110` 和 `web/modules/skill-tree-styles.mjs:2`：完整表单、详情、设置及几乎全部样式集中在少数长行。建议按组件/职责展开模板和处理函数，便于审查关系保留、错误处理及可访问性。
- **[P3] reduced-motion 测试只验证媒体模拟已开启。** `web/tests/skill-tree-ui-browser.test.mjs:65–66`：`matchMedia(...).matches` 不证明实际元素的动画、过渡或滚动效果受到限制。样式已有对应规则，建议补充代表元素的计算样式或实际行为断言。

## Verified strengths and boundaries

Service-only structural writes; dialogs outside graph rerender and retain failed drafts; explicit repair then restore; copied target impact preview; manual stable source ID and conserved allocations; actual isolated host commit and page reload; theme/font/mobile/focus styles. Reviewer inspected mobile-editor, large-font-detail and dark screenshots.

Cannot verify from Task2 diff: runtime registration, running focus protection, actual log/base reward/allocation atomicity, Advisor permissions/calibration, KB cross-storage retry; these remain Task3/4/5. Chrome lifecycle instability remains explicit Task6 issue.

Reviewer performed read-only diff/brief/report review and a focused domain check at lines147–155,386–397 for archived relations (domain applies arrays directly). No tests rerun, no mutations/subagents. The installed reviewer template was found under superpowers7.0.1 after old6.4.2 path became unavailable.
