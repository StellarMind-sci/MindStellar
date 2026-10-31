# 知识库正式文件工作区 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline. 用户已要求开始实现，直接执行，不重复请求设计批准。

**Goal:** 将确认的布局接入正式知识库，首先交付可独立使用的文件阅读、笔记编辑与安全保存。
**Architecture:** 保留旧页面为 knowledge-base-legacy.html；正式入口复用已审阅布局，使用独立文件访问模块和 IndexedDB 工作区存储。浏览器授权句柄先支持本地文本保存；本机监听和复杂文档引擎另行验收，不伪装支持。
**Tech Stack:** 原生 JS/CSS、File System Access、IndexedDB、现有 PDF.js。
**Spec:** docs/superpowers/specs/2026-10-16-knowledge-base-design.md

## Global Constraints
- 不提交、推送、发布，不修改无关脏文件，不改写旧 knowledgeBaseData_v1。
- 无 AI 独立可用；正式版不带模拟 AI、演示资料或原型设置。
- 所有原文件写入只由用户保存触发，失败保留草稿；来源变化不得覆盖未保存修改。
- 不上传资料，不引入大型文档服务。

## Review Focus
- 同长度/同时间戳的外部修改：内容摘要核验。
- 写入失败和权限拒绝：草稿保留，无虚假成功。
- 保存过程中继续编辑或切换：保存快照不清除后来编辑。
- 刷新后的笔记与媒体：持久存储恢复。
- 窄屏/深色/大字号：检查真实布局，不只源码。

### Task 1: 文件保存契约
Files: web/modules/knowledge-file-access.mjs, web/tests/knowledge-file-access.test.mjs
Interfaces: fingerprint(file), saveText(handle,text,expectedVersion) -> {file,version}。
- [x] RED: 内容摘要检测版本冲突、权限/写入失败、成功保存后读取验证。
- [x] 实现并运行 node --test web/tests/knowledge-file-access.test.mjs。

### Task 2: 正式页面与持久化
Files: web/knowledge-base.html, web/knowledge-base-legacy.html, web/modules/knowledge-workspace.mjs, web/modules/knowledge-workspace.css, web/modules/knowledge-workspace-store.mjs, web/scripts/knowledge-pdf-runtime.js。
- [x] 浏览器 RED：正式入口显示新布局，无演示资料；新建/编辑/保存/重载；旧入口可访问。
- [x] 接入布局、文本保存、PDF 多文件阅读、目录、分页、搜索、分享、持久媒体。
- [x] 删除模拟 AI；未完成的 AI 集成不显示可发送的假入口。
- [x] 保护草稿与冲突，保存后重读验证；正常关闭提示未保存修改。
- [x] 浏览器验证桌面/窄屏/主题/字号及失败恢复。

### Task 3: 验收与后续边界
- [x] 运行相关测试和项目测试，记录失败而不覆盖其他人的改动。
- [x] 独立审阅本次改动，修复重要问题。
- [x] 更新验收记录：原注释 1–8 对应正式能力与剩余工作。

## 后续完整目标（不得计入本阶段完成）
本机服务原子保存及 OS 监听；Office DOC/DOCX/XLS/XLSX/PPT/PPTX 与 PDF 原格式编辑引擎；OCR；真实 AI 当前资料接口和不可变引用证据；完整备份/恢复及插件停用生命周期。它们需要独立端到端样例，不以文本提取或下载冒充编辑保存。

## 执行结果
本阶段实施与专项验证完成，详见 docs/knowledge-workspace-acceptance-2026-10-17.md。全量回归有 9 项失败；后续完整目标仍未完成。媒体导出采取内嵌数据，浏览器句柄不能保证跨应用原子版本交换。无提交。
