# Task3 independent review — /root/skill_tree_host_review

Spec compliance FAIL. Task quality Needs fixes. Three Important findings; no Critical reported.

## Important — P1：插件停用时清除关联会造成两套记录不一致

位置：web/modules/skill-tree-service.mjs:74；web/modules/skill-tree-host.mjs:35。

当插件已停用，用户编辑已有学习记录并取消全部能力关联，allocations=[] 不触发 pending 检查，而 wasEnabled=false 又跳过 learning.allocate。随后宿主仍将会话的 skillNodes、skillAllocations 清空并删除 pending 标记，返回成功。技能权威分配中的原分钟数完全没有清除。

审查者用内存状态定向复现：创建并关联20分钟记录，停用插件，调用实际host.editSession(...,[])，得到 sessionSkillNodes:[]、sessionSkillAllocations:[]、authoritativeMinutes:20、pending:false。

应在停用时拒绝改变已有技能分配，并保留输入；或者采用明确允许的原子更正规则。不能成功保存一个与技能权威数据不一致的会话。

## Important — P2：编辑旧日志会静默删除原有能力关联

位置：web/知星MindStellar-v1.0.html:6291；web/modules/skill-tree-host.mjs:30。

旧会话只有 skillNodes，没有新加入的 skillAllocations。当前编辑表单只读取 pendingSkillAllocation.allocations 或 skillAllocations，因此旧关联不会显示。用户仅修改日志文字或专注度，保存时仍提交空 allocations；宿主重新构造会话时将原有 skillNodes 改成空数组。

这违反旧记录保护与“学习记录的 skillNodes 继续可识别”要求，也使一次普通文字更正意外改变报告中的历史关联。

应区分“没有精确分配的旧记录”“用户未修改关联”和“用户明确清除关联”。保留旧关联元数据，且不能为了填表而把迁移累计分钟再次当作新学习计入。

## Important — P2：阶段变化后的待处理关联不能直接改到同一能力的新阶段

位置：web/知星MindStellar-v1.0.html:6287、6291、6295。

待处理记录保留旧 phaseId 是正确的，但更正表单把该值固定在 checkbox 的 data-phase 上。添加能力选项排除了已有行中的节点，addSessionAllocationNode 也拒绝已有节点。

专注期间能力开启下一阶段→保存为待处理记录→打开日志更正→用户无法选择同一能力的当前阶段，直接保存仍被拒绝。当前标签只检查节点 canLearn，阶段已经失效的行还可能显示为普通有效行。用户只能先清除关联保存，再重新打开添加，或改到其他能力；这不是表单所承诺的直接重新分配流程。

应显示阶段失效状态，并提供显式确认后改到当前阶段的入口，保留原来源 ID、实际时长与基础奖励。

## Strengths and boundaries

Shared queue/request cloning/throwing guard/synchronous commit compatible with host. Atomic session/baseSP/allocation and source idempotence; first timestamp/phase capture and unfinished timer protection; save-before-reset; local initialization failure; actual isolated host browser tests.

Task4 old AI notes/adapter/permissions and Task5 KB/backup remain unverified later work. Current host command exit1 only Chrome cleanup hook; prior green does not substitute final full green. Report/theme/font/Android later.

Minor: unchanged browser cleanup failure remains Task6 infrastructure issue; do not claim current command green.

Read-only complete diff/brief/report/spec review, targeted checks of source.commit rollback/guard, timer/task selection paths, domain allocation revisions and streak calculation. Only the described memory reproduction was run. No browser suites rerun, mutations or subagents.