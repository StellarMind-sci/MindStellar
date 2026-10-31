# 知识库正式工作区第一阶段验收 · 2026-10-17

用户批准按审阅布局开始实现。本次已替换 web/knowledge-base.html 正式入口；原页面原样保存在 web/knowledge-base-legacy.html，旧知识树、卡片和复习数据键不变。主应用原有打开知识库的动作会进入新页面。仅网页端接入，未同步根目录或移动端副本，未提交、推送或发布。

## 原编号对应结果

| 原编号 | 正式实现 | 本次验证与未完成边界 |
|---|---|---|
| 1 | 删除模拟 AI 状态与假回复，当前隐藏 AI 入口 | 无 AI 独立阅读编辑已验证。真实插件状态、底部聊天和不可变引用证据仍待接入；本条尚未完成 |
| 2 | 统一打开/拖入；文本读取、编辑、授权句柄保存原文件，保存前内容摘要核对，写后重读；外部修改冲突保留草稿 | Node 内容摘要测试及 Chrome 真实 OPFS 文件句柄验证。浏览器每 2 秒检查，不是 Windows OS 监听；普通 File 需另存为。浏览器写入不具备跨应用原子 compare-and-swap，仍存在核对后的外部写入窗口；本机服务契约待做 |
| 3 | 无文件夹关联、子目录和排除配置 | 正式页面渲染检查通过 |
| 4 | 复用审阅 SVG 编辑工具与单阅读/编辑区，保留名称和悬停提示 | 编辑、目录、分页实际操作通过；轻量 Markdown 渲染不代表完整语法兼容；代码暂按笔记显示 |
| 5 | 分享与导出并列，复制文字和浏览器系统分享，导出当前内容 | 不创建公开链接、不自动发送；媒体导出/文本原文件保存内嵌 data URI，不依赖临时 Blob URL。未实际发送到外部应用 |
| 6 | 媒体 Blob 保存在独立 IndexedDB；笔记保存后重开恢复媒体引用 | 浏览器验证存储恢复和异步插入时切换文档；媒体序列化测试验证导出带原始字节。音视频解码能力沿用浏览器；本次未重新完成 WAV/WebM 播放验收；外部播放器对内嵌 Markdown HTML 支持有差异 |
| 7 | 本地 PDF Canvas 阅读、多文件列表、前后翻页、页码输入 | 两本真实两页 PDF 打开与翻页、损坏 PDF 报错保留当前文档通过。PDF 编辑及原格式保存尚未实现；专用 Worker、大文件资源上限、长期阅读位置恢复仍待完成 |
| 8 | H2 章节分页、H3 目录、单区阅读编辑 | 两节与三级标题目录操作通过。章节页不是纸张物理页 |

## 数据与交互证据

- 新笔记保存进 mindstellar-knowledge-workspace-v1 IndexedDB；不复用原型草稿键，不写旧 knowledgeBaseData_v1。
- 浏览器覆盖新建/编辑/保存/刷新重开、媒体恢复、旧数据不变、文件冲突、保留草稿后仍阻止覆盖、写入失败保留编辑。
- 独立审阅发现并修复四种异步交错：保存等待期间输入；读取外部内容期间输入；载入外部版本期间切换文档；插入媒体期间切换文档。增加延迟存储与文件读取场景验证。
- 系统外观配置的明暗模式、配色和字号同步到工作区；1280×900 桌面、390×844 深色大字号实际渲染和侧栏遮罩通过。
- 浏览器测试用 OPFS 真实 FileSystemFileHandle 验证 API 保存行为，不能替代用户磁盘路径选择器、Windows 权限/跨应用保存和文件系统监听验收。
- 原版 legacy HTML 与修改前内容逐字节保持相同；旧版仍由原脚本读取原数据。

## 测试结果

专项命令（仓库根目录）：
`node --test web/tests/knowledge-file-access.test.mjs web/tests/knowledge-media.test.mjs web/tests/knowledge-workspace-browser.test.mjs`

结果：7/7 通过，0 失败。浏览器单项包含多个端到端交互断言；无未捕获异常。
[专项日志](qa/2026-10-17-knowledge-focused.log) · [桌面截图](qa/2026-10-17-knowledge-desktop.png) · [窄屏截图](qa/2026-10-17-knowledge-mobile.png)

全量命令：`node --test --test-concurrency=2 web/tests/*.test.mjs`
结果：892 tests，883 pass，9 fail。全量运行后新增媒体测试及异步修复已用专项重新验证，未重复全量。
[全量日志](qa/2026-10-17-knowledge-regression.log)

失败清单（未修改这些已有测试或相关业务代码，不能宣称全量通过，也未做干净基线对比来断言失败来源）：
1. ai-advisor-settings-ui：requested preferences support style rename/delete, preset restore and a soft rectangular apply control。
2. ai-advisor-window：star launcher keeps its icon with a muted lavender slate palette in both schemes。
3. ai-report-analysis：each report block shows only latest approved red ink for that range; summary preserves complete immutable history。
4. import-center-browser：real XLSX with formatted time cells, AI and backup import reach persisted plan。
5. import-center-browser：real local text PDF parses offline, including a single period。
6. import-center-browser：text PDF column table imports course rows。
7. import-center-browser：full backup restoration saves recovery copy and malformed backup never overwrites。
8. import-center：backup accepts actual version 1 format while rejecting corrupt time cards。
9. workspace-refresh-browser：report image can be copied from local runtime with network blocked。

## 下一阶段

Office 旧/新格式与 PDF 原格式编辑引擎、OCR、真实 AI 输入/引用、插件停用和卸载生命周期、工作区完整备份恢复、本机 OS 文件监听与保存协议均未完成。本次交付是正式工作区第一阶段，不能称为完整知识库插件完成。工作区 IndexedDB 尚未接入主应用备份，重要笔记请使用导出保留；关闭有未保存编辑时浏览器会提示。
