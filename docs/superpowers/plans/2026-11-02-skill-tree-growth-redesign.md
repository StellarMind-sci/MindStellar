# 技能树成长图改版 Implementation Plan
> **For agentic workers:** Use superpowers:executing-plans; implement and verify task by task.
**Goal:** 将批准的草图接入正式技能树，增加自动整理与一次撤销。
**Architecture:** 原有能力/学习/SP 服务保持唯一数据来源；图册选择独立树、领域或路线引用图，主题图共享能力 ID/进度。纯函数分层布局，坐标按视图事务保存。
**Tech Stack:** 原生 ES modules / SVG / CSS / esbuild。
**Spec:** docs/design/skill-tree-v2-preview/index.html（用户批准，新增一键校准线路要求）。

## Global Constraints
- 用户批准继续实施；沿用当前包含未提交成果的 checkout，不提交、不清理。
- 保留真实学习、SP、知识库、Agent、历史、阶段与归档。
- 复用主题变量和 SVG；图标按钮有名称和提示。
- 浏览为徽章成长树；编排展开卡片/端口。
- 同一树的领域/路线主题图引用相同能力；模板创建独立树，不按同名合并。
- 初次分层排列是显示投影，不覆盖旧坐标；用户拖动/整理才保存当前视图布局。
- 整理仅改布局，一次事务；失败不改原图；过期撤销拒绝。

## Review Focus
- 大量课程、长标题、150% 字号：不重叠，聚合和定位可用。
- 多前置与跨层边：方向正确、不穿过节点正文。
- 切换/刷新：视图和布局保留，共享能力不重复计时。
- 保存失败/并发更新：原图不变，中文恢复提示。
- 归档/新建：旧树保留，失效图引用回退。

### Task 1: 图投影与布局事务
Files: new web/modules/skill-tree-layout.mjs; modify skill-tree-domain.mjs; new tests/skill-tree-growth.test.mjs.
Interfaces: visibleSkillNodes(data), skillViewKey(data), layoutSkillGraph(nodes,domains) -> {positions,domains}; tree.select, layout.save commands.
- [x] RED: 多树选择；主题图含前置/共享 ID；布局确定性、层级、间距、无输入修改；事务不影响成长。
- [x] Implement strict per-view validation/persistence and multi-tree lifecycle.
- [x] GREEN: growth + domain/service/backup tests.

### Task 2: 正式图册与成长/编排 UI
Files: skill-tree-graph.mjs, skill-tree-ui.mjs, skill-tree-styles.mjs, growth-browser test.
Interfaces: graph.getLayout(), fit(), center(), onMove.
- [x] RED browser: 图册切换；整理/撤销；失败不改；刷新保留。
- [x] Implement graph badges, routed SVG, editor ports, gallery/create separation, overview/minimap, themes.
- [x] Preserve keyboard movement, connection, details, learning and plugin actions.
- [x] GREEN desktop/narrow light/dark and large font render evidence.

### Task 3: 构建与验收
- [x] Build host bundle and sync changed mobile modules.
- [x] Run relevant domain/service/backup/host/knowledge/advisor regression tests.
- [x] Verify actual server, capture screenshots, record tests and review.

