# Skill Tree Implementation Plan

> Use superpowers:subagent-driven-development. Q37 用户已授权自主规划和开发；不提交、推送或发布。

**Goal:** 完整实现技能成长图、编辑、学习/SP、模板、顾问与可选知识库联动。
**Architecture:** state.skillTree 是唯一权威，领域规则通过宿主同步草稿 commit 原子保存，界面与顾问调用同一服务。
**Tech Stack:** ES modules、SVG、Node test、现有浏览器测试、Android。
**Spec:** docs/superpowers/specs/2026-10-23-skill-tree-design.md

## Global Constraints

- 完整覆盖设计 A–J，不延期 AI 或知识库。
- 1SP=18分钟，上限30%；50%奖5、100%再奖15，每阶段档位只结算一次。
- 严格前置默认100%，既得资格保留；锁定节点仅允许用户确认的顾问校准例外。
- 实际分钟、SP等效分钟、校准分开；新阶段仅用户激活。
- 保留所有既有数据和未提交改动；复用主题与SVG，验证390px/大字号/键盘。

## Review Focus

1. 提交失败/冲突不能部分扣费或重复领奖（任务1/3）。
2. 迁移无来源ID的旧累计不能重新从会话推算加倍（任务1）。
3. 归档前置不能把后继静默放开（任务1/2）。
4. 撤权或过期AI结果不能覆盖新学习（任务4）。
5. 资料创建成功但关联失败，重试复用文档ID（任务5）。

## Interfaces

新文件均在 web/modules：skill-tree-domain.mjs（纯规则）、skill-tree-service.mjs（事务）、skill-tree-templates.mjs（静态模板）、skill-tree-graph.mjs/skill-tree-ui.mjs/skill-tree-styles.mjs（图与表单）、skill-tree-advisor.mjs、skill-tree-knowledge.mjs。
createSkillTreeService(api,{legacyTreeData}) 返回 initialize():Promise、readSnapshot():{data,sp,revision,enabled}、subscribe(fn):unsubscribe、dispatch(command,expectedRevision?,actor?):Promise<{snapshot,result,events}>。api=getState/commit/toast；快照复制。
evaluateNode(data,nodeId) 返回 phase/progress/actualMinutes/spMinutes/calibrationMinutes/canLearn/missingPrerequisites。
mutateSkillTreeState(state,command,{actor,now,id}) 为同步草稿变更。actor=user或advisor，advisor不能确认校准、有积累目标变更或激活新阶段。
state.skillTree.version=1，revision递增；trees/domains/nodes/routes/phases/allocations/spContributions/calibrations/milestoneClaims/accessGrants/templates 为稳定id数组；activeTreeId/settings/viewState/migration 独立字段。节点 treeId/domainId/activePhaseId/prerequisites[{nodeId,threshold}]/waivePrerequisites/position/archived；phase.nodeId/targetMinutes/goal。
命令 tree/domain/node/route.create/update/archive/restore；learning.allocate{sourceId,totalMinutes,allocations,startNodeId}；sp.contribute；calibration.apply；phase.next/target；settings.update；template.save/apply；view.update；reference.add/remove。具体字段由核心实现后补充契约，后续模块一致复用。

## Task 1: 核心、迁移、事务

- [ ] 先写 web/tests/skill-tree-domain.test.mjs、skill-tree-service.test.mjs：60分钟40/20守恒及重试；10SP兑换180分钟；超30%拒绝且不扣点；跨两档20奖励；锁定/环路/归档前置；新阶段0保留历史。运行 node --test 验证预期失败。
- [ ] 实现三个核心模块；覆盖树级归档恢复、共享路线、模板净化、迁移快照且不补奖、目标变更确认、倍率不追溯、事务冲突和失败回滚。
- [ ] 同测试命令GREEN，记录API和证据，独立审查。

## Task 2: 图和编辑

- [ ] web/tests/skill-tree-ui-browser.test.mjs 先测拖动/连线/保存重开、环路提示、归档恢复、模板、最近学习定位并验证RED。
- [ ] initializeSkillTreeUI(api,{service,onStartLearning,knowledge,advisor}) 返回 render/openNode/renderSettings/destroy；实现pan/zoom/fit、独立编辑模式、详情、分配、SP、目标预览、新阶段、恢复入口。只经服务保存。
- [ ] 桌面浅深色、大字号、390px、键盘、reduced-motion实际渲染与操作验证，保存截图。

## Task 3: 宿主学习

- [ ] web/tests/skill-tree-host-browser.test.mjs 先验证无任务专注、既有计时保护、保存重试、多能力分配、中途归档保留记录。
- [ ] 修改HTML和learning-workspace-runtime-entry.mjs作桥接；统一技能选择器/任务/报告目录；关闭旧addSkillHours双写。
- [ ] recordSession及调用方等持久化成功才重置；会话和分配同次commit，无效关联保留待处理意图。
- [ ] npm run build:workspace；验证插件停用重开、导航、专注、日志、设置回归。

## Task 4: 顾问

- [ ] skill-tree-advisor.test.mjs及浏览器先验证CRUD权限、结构自主应用、校准确认、撤权过期取消、结果去重。
- [ ] 新适配器接现有ai-advisor-domain/service/settings/cards/background/connection，拒绝任意成长字段；两页同源权限；复用事件/手动/定时，不虚报后台已应用。
- [ ] Android AdvisorPolicy/AdvisorWorker 工具与提示同步；受控模型端到端测试及原生策略/构建验证。

## Task 5: 知识库与备份

- [ ] skill-tree-knowledge.test.mjs先验证默认无关联、ID稳定、失效、创建成功关联失败后重试不复制。
- [ ] 适配现有选择/新建流程、版本化成果引用；删除关联不删除资料。
- [ ] data-management/timetable-importers恢复校验与mobile state-codec往返测试，新旧格式兼容、损坏拒绝不覆盖。知识库回归与mobile npm test。

## Task 6: 完整验收

- [ ] web npm test、mobile npm test、构建，逐项处理或明确记录失败，不冒充通过。
- [ ] docs/skill-tree-acceptance-2026-10-23.md对应A–J/Q1–Q36，附实际截图、行为与命令。
- [ ] 独立整体审查和修复复验，全部完成才交付。

## Execution ledger

初始仓库main有大量原有改动；原地按文件所有权开发，保留全部原改动，不切换或清理。基线web npm test的浏览器清理遭Get-CimInstance沙箱拒绝，尚无完整基线通过结论。
