# 旧数据与备份恢复兼容修复 Implementation Plan

> **For agentic workers:** Use systematic debugging and test-driven execution. User explicitly authorizes implementation in the existing checkout. No worktree, commits or publishing.

**Goal:** 旧技能树与日期待定事件可保全、迁移、恢复；异常当前数据不死锁有效目标恢复。
**Architecture:** 严格共享格式分类；存储事务迁移；日期待定语义一致；仅恢复前保护允许明确标记的原始副本，待恢复目标仍严格校验。
**Tech Stack:** JavaScript modules、Node test、正式HTML bundle、隔离Chrome/CDP。
**Spec:** 用户2026-10-31本聊天A–E及验证要求。

## 约束
- 原诊断副本只读且SHA256已匹配；不是可恢复备份，不复制个人数据到仓库。
- 用户最新确认当前页面一直打开、58SP；不冒称已通过工具读取实时内存，不触碰个人profile。
- 保留已有修改，逐文件基线；不改desktop/mobile/APK，不提交推送。

## 任务与验证
- [x] A/B skill-tree-domain/service/backup：统一absent/legacy/new/invalid分类；存储定义优先，内置历史定义保留，不擅自激活；RED→GREEN覆盖幂等、事务失败重试、严格拒绝损坏。
- [x] C reminders-backup/UI/host saveKeyDates：两入口允许空日期、非法非空拒绝、待定不触发提醒；重要事件文案统一而协议键不变。
- [x] D/E data-management：旧数据导出/分享/每日副本正常；恢复目标严格校验，异常当前数据用明确原始guard保留，guard写失败禁止replace。
- [x] 集成：实际生成JSON文件并重读核对IDs；预置旧数据的正常UI迁移重载；桌面390px浅深大字号；异常恢复与失败重试。
- [x] 构建正式bundle并比对本地HTTP产物hash；关联回归、逐项报告真实边界。

## 审查重点
- 自定义与内置定义同ID时不能覆盖自定义；隐藏历史名称目标笔记投入资格全部保留。
- 不放宽新版白名单；不删除待定事件；不把原始guard当有效备份直接恢复。
- 保护写失败不改当前数据；新目标合并默认值后仍合法；错误提示给实际可执行恢复路径。