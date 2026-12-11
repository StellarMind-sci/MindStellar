# CS Curriculum Templates Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline. User approved continuing the proposed design; no further permission gate for routine implementation.

**Goal:** 用两份可直接学习的真实课程地图替换占位模板。
**Architecture:** 静态课程数据生成现有模板结构；领域分组、课程目标与路线；有限扩展模板允许的 externalLinks 字段并保留严格验证。
**Tech Stack:** JavaScript modules, Node test, esbuild, isolated Chrome.
**Spec:** ../specs/2026-11-02-cs-curriculum-templates-design.md

## Global Constraints
保留现有 checkout 的其他改动与个人学习状态；不提交推送；仅 web 与文档。资源注明来源与估算，选修不变必修。

## Review Focus
- 两个模板分别可实例化，前置无环且有可开始的节点。
- 保存再应用和备份往返保留链接，不复制个人笔记/成长/SP。
- 完整课程图与已有图追加时不能重叠。
- 替代课程不互相锁死；所有路线引用存在节点。
- 窄屏、大字号、主题下选择模板与节点详情可操作。

## Tasks
- [x] 1. 读取并固定上游课程目录、课程页与许可；编写来源记录，生成 OSSU/CS 自学指南两份分领域课程数据。
- [x] 2. 在 web/tests/skill-tree-curriculum.test.mjs 添加模板覆盖、引用、应用/保存/备份行为失败测试；扩展 web/modules/skill-tree-domain.mjs 模板资料复制与验证，移除旧内置模板。
- [x] 3. 更新 web/modules/skill-tree-ui.mjs 的模板简介与路线提示，复用现有图标和样式；旧 UI 测试改用独立合成模板；新增真实课程模板浏览器验收。
- [x] 4. 构建 workspace 及关联 imports bundles；运行新增测试及 skill-tree/legacy/backup 关联回归，核对本地服务产物；记录截图与逐项验收，最后只读独立复核。

## Progress
已核对旧模板只含两个节点；模板校验和实例化未携带 externalLinks。用户批准采用完整地图＋推荐路线。

最终：OSSU64节点，CS自学指南114节点；149/149关联回归，3/3课程浏览器，三个bundle与源码及本地服务字节一致。独立复核两项内容问题已取得RED→GREEN并确认关闭。详见 ../../cs-curriculum-template-acceptance-2026-11-02.md。

Ruling: 保留当前 checkout，不提交推送。课程篇目按上游课程导航覆盖，非课程工具文章与书单留在来源文档。长说明折叠、路线边筛选仅为大课程地图可读性，不改变数据或先修规则。备份校验也在导入bundle中，故需一并更新两个关联imports产物。
