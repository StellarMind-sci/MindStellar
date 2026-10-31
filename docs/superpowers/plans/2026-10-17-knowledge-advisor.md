# 知识库 AI 与生命周期 Implementation Plan

> **For agentic workers:** 使用 superpowers:executing-plans，在当前工作区继续执行。用户已要求继续，不再重复确认已批准的布局。

**Goal:** 正式工作区底部接入真实模型传输、限定当前页/节资料和不可变引用，插件停用取消访问并保留数据。
**Architecture:** 复用现有 createAdvisorTransport、modelConnectionConfig、顾问人格配置和安全错误文案；增加限定知识文档范围的轻量对话控制器，不实例化完整主顾问工具执行器。后者默认包含其他学习数据和业务工具，与当前页授权范围不符。对话/证据存入现有工作区 IndexedDB v2，证据使用只增不改操作。
**Tech Stack:** 原生 JS、已有 AI transport、IndexedDB、PDF.js 文本层、Node test、真实 Chrome + 本机 HTTP 测试服务。
**Spec:** docs/superpowers/specs/2026-10-16-knowledge-base-design.md

## Global Constraints
- 不改动既有 AI 顾问业务代码及主状态，不暴露密钥，不增加模型供应商配置入口。
- 仅点击发送才调用模型；测试只调用本地模拟服务，不向真实提供方发送资料。
- 未安装/未启用 AI 时入口完全隐藏；关闭面板不改变笔记。
- 当前页/节内容作为不可信资料，工具列表为空；历史只取同一文档。
- 历史引用展示当时快照，不能替换成当前文件文字。
- 不提交、推送或发布；Office/PDF 编辑、OCR、全量备份仍后续。

## Review Focus
- 请求等待时切换文档：结果仍归原文档，页面不跳回。
- 异步提取/PDF 读取或保存证据期间停用：不继续发送或显示成功。
- 模型失败或取消：输入和原资料不丢失，错误不暴露原始异常。
- 已有 v1 IndexedDB 升级：笔记、媒体不丢失；另一旧页面占用时可解释恢复。
- 模型幻觉工具调用和 HTML：不执行工具、不执行脚本，不伪装执行成功。

### Task 1: 有范围的对话控制器
Files: web/modules/knowledge-advisor.mjs, web/tests/knowledge-advisor.test.mjs。
Interfaces: createKnowledgeAdvisor({getState,transport,store,onChange}) -> availability(),send({question,evidence}),sync(),stop(),busy, list(docId)。store={addEvidence,putTurn,listTurns}；snapshot={docId,name,text,location,page,version}。
- [x] RED 验证不混入其他文档/主应用数据，空工具列表，证据先持久化再发送。
- [x] 验证 disabled/权限/取消/存储失败均不泄漏访问；失败保留用户问题。
- [x] 实现并运行 node --test web/tests/knowledge-advisor.test.mjs。

### Task 2: 存储、底部 UI 和当前文档提取
Files: knowledge-workspace-store.mjs, knowledge-workspace.mjs/.css, knowledge-base.html, web/tests/knowledge-advisor-browser.test.mjs。
- [x] RED 验证安装开关、真实本地 HTTP 请求、成功/失败/取消、历史引用、切换文档、重载恢复。
- [x] 数据库升级至 v2，增加 evidence/turns，旧数据原样保留。
- [x] 文本当前节/PDF 当前页提取，扫描页无文字时提示 OCR 尚未接入；剔除媒体数据 URL，不自动上传媒体。
- [x] 停用知识库时暂停来源检查和编辑入口，保留阅读/导出用于保护草稿；AI 停用只影响 AI。
- [x] 桌面与 390px 深色大字号验证面板不遮挡分页、关闭后释放空间。

### Task 3: 验证与审阅
- [x] 知识库全部专项测试及相关 AI transport/settings 回归。
- [x] 按执行技能进行独立审阅，修复重要问题后重新测试。
- [x] 记录原注释 1/2/7 的进展和未完成能力；不将本地模拟服务当真实外部模型实测。

## 实施记录
- 样式最终放在 web/assets/knowledge-workspace.css，以符合正式服务既有静态白名单；服务器只增加 legacy HTML 一条允许项。
- 增加 knowledge-advisor-ui.mjs 分离底部 UI；增加正式服务器及升级阻塞浏览器测试。
- 独立审阅三项问题均有失败复现及修复验证。完整结果见 docs/knowledge-advisor-acceptance-2026-10-17.md。
- 主顾问原有业务代码和主数据未修改；本阶段使用共享传输和配置、独立文档会话，不接入业务工具。
