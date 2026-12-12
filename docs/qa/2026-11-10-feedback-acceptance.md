# 反馈修复与通知美化验收

日期：2026-11-10（Asia/Tokyo）。范围为 Web、本机服务与心流浏览器扩展；未提交、发布或同步 mobile。

## 逐项对应

| 原要求 | 实现结果 | 验证 |
|---|---|---|
| 技能树正文1 | 首次整理只展示 OSSU 与 CS 自学指南两棵课程树，分别64和114个节点。其他已有树可逆归档，保留笔记、布局、节点、任务关联及学习账本；之后新建的树不被重复归档 | feedback、legacy-compat、service、curriculum 测试；完整构建页面检查及截图 |
| 心流1 | 网站显示页内通知；应用显示 Windows 右下角独立提示，保持不抢焦点 | 隔离 Edge 真实扩展与原生窗口检查 |
| 心流2 | 禁止目标显示实时倒计时，可点击通知/返回按钮回到知星；过期会话不能操作新会话 | extension、monitor、runtime 测试及真实扩展操作 |
| 心流3 | 灰名单直接提供允许学习、列入禁止、返回学习三个按钮 | 真实扩展操作验证服务名单变化；Windows 三按钮消息验证 |
| 心流4 | 资格取消后普通计时继续；待写日志提供重新打开入口。稍后填写可切页，刷新不强制打开拦路弹窗，恢复正文、任务、分钟分配和评分；只结算一次 | timer-feedback-browser 三项实际交互，包含弹窗打开失败 |
| 注释1 | 自动布局限制横向列数，依赖向下；悬浮/键盘聚焦突出递归前置节点与线，支持减少动态效果偏好 | 布局拓扑与宽度测试、真实 DOM 动画检查 |
| 注释2 | 设置导航进入主侧栏，返回恢复原页面；窄屏使用同一抽屉，插件开关同步 | workspace-navigation-feedback-browser 桌面与390px深色大字号 |
| 注释3 | 搜索分组补齐语义 SVG 图标和分隔线 | global-search-ui-browser 实际渲染、键盘和窄屏 |
| 注释4 | 移除检索范围控件 | 搜索界面检查 |
| 注释5 | 技能树本地搜索、公开 GitHub 搜索、添加项目引用、多选交给启用的 AI 顾问；Agent 可搜索仓库、分段读取 README/文件及目录，沿用提案确认 | 添加后重开保留、失败反馈、插件门控、工具权限测试；在线读取两个指定项目 |
| 注释6 | 移除重复品牌顶栏，调整知识库与窄屏导航相关高度 | navigation 测试及完整页面截图 |
| 注释7 | 学习模式选中态增强颜色、描边与底部强调 | timer-feedback-browser 桌面及深色大字号截图 |
| 注释8 | 学习、休息、心流并列；心流页内展示挑战时长、SP投入、收益及两个操作 | 实际点击和收益更新检查；保留现有结算测试 |
| 注释9 | 自定义学习与休息使用可操作的时长弹窗 | 实际输入42分钟学习、7分钟休息并确认计时状态 |
| 补充：通知美化 | 暖纸新叶配色、圆角卡片、来源标识、目标区域、主次按钮、醒目倒计时；网页支持系统深色、减少动态效果与高对比，原生支持系统深色/高对比，去掉旧式标题栏 | 更新后的网页、原生通知重新运行；实际截图人工检查 |

## 执行证据

- `tmp/feedback-final-unit.log`：207/207通过，0跳过。覆盖技能树、心流、计时器、导航、搜索、GitHub及提案工具相关模块。
- `tmp/feedback-final-browser.log`：搜索、三个计时反馈场景、设置导航共5项通过；技能树一项在清理浏览器进程时超时。单独重跑 `tmp/feedback-tree-final-browser.log` 1/1通过，实际搜索、持久化、前置突出检查通过。
- `tmp/feedback-final-build.log`：完整构建通过。首次沙箱阻止覆盖生成的 KaTeX 文件，授权环境重跑成功。
- `tmp/feedback-tree-live.log`：完整构建页面展示64/114节点两棵课程树，异常列表为空；检查桌面与390px深色20px字号。
- 美化后：`tmp/feedback-polish-notices.log` 3/3通过；最后原生对齐与UTF-8调整后 `tmp/feedback-polish-native-final.log` 2/2通过；真实 Edge 扩展 `tmp/feedback-polish-extension.log` 2/2通过。原生计时与三个按钮、网页倒计时与失效反馈均有实际运行证据。
- `tmp/github-feedback-live.mjs` 在线运行成功：搜索OSSU，读取29218字符README（首段24000，支持续读），读取CS自学指南根目录11项。
- 本地预览在 `http://127.0.0.1:18765/` 启动更新后的服务；未调用付费模型。

## 截图

- 完整技能树：`tmp/feedback-tree-full-desktop.png`、`tmp/feedback-tree-full-narrow.png`。
- 设置与心流：`tmp/feedback-settings-desktop.png`、`tmp/feedback-settings-narrow-dark.png`、`tmp/feedback-flow-desktop.png`、`tmp/feedback-flow-narrow-dark.png`。
- 最终通知：`tmp/notification-native-grey.png`、`tmp/notification-native-block.png`；`web/test-results/flow-extension-real-grey.png`、`web/test-results/flow-extension-real-block.png`；`web/test-results/flow-notice-grey-dark.png`、`web/test-results/flow-notice-block-dark.png`。

## 验证边界

- Edge扩展、网页与服务通信是真实运行，测试中的浏览器前台进程信号为模拟；原生进程采样另行实测。没有宣称所有操作系统、任意第三方网站与原生采样组合都已验证。浏览器内部页面等不能注入的页面仍使用既有回退方式。
- 课程内容沿用已有来源快照（详见 `docs/cs-curriculum-template-sources.md`），未宣称实时同步所有上游课程变化。
- AI侧验证覆盖项目引用、搜索/读取工具与提案权限；未执行真实付费模型的生成会话。
- 用户已安装的浏览器扩展需要重新加载，并刷新目标网页以启用新通知脚本。测试使用隔离浏览器配置，未修改用户日常浏览器配置。
