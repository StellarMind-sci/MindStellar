# AI 顾问实施与验收

2026-10-09：个人端多连接重制以 [当前使用说明](../web/README.md)、[厂商支持边界](ai-provider-support.md)、[阶段验证](ai-personal-acceptance.md) 为准。新版成品目录为 `desktop/dist/personal/MindStellar-win32-x64`；保留旧版。下文 2026-10-08 成品已被用户拒收，历史测试通过不代表用户验收通过，不作为本次完成证据。

## 2026-10-08 及此前历史记录（不作为当前验收）

Q1–Q12 已确认并实现于正式网页开发副本与移动端源代码。原始根目录 HTML 保留；没有提交、推送、生成 APK 或发布。

当前运行方式已改为 Windows 应用内置连接，无独立助手、配对码或固定助手端口。下文 2026-10-07 的测试数与重制记录保留为历史证据，不作为当前成品验收。2026-10-08 的实施和最终验收以 [直接连接计划](ai-direct-connection-plan.md) 与 [厂商支持说明](ai-provider-support.md) 为准。

当前阶段已完成本地验收：Web 460/460、移动端 96/96、打包 Windows 原生 3/3，全部 exit 0、无失败/取消/跳过；实际成品宽屏和窄屏截图已逐张检查。可运行 `desktop/dist/MindStellar-win32-x64/MindStellar.exe`，必须保留整个目录。真实用户登录、产品准入、实体 Android 及对外发布仍未验证。

## 可用能力

- 内置 AI 顾问可安装/卸载，所有内置插件卸载均要求确认。卸载停止请求、撤销本机凭据、取消后台任务；保留对话、人设、批注、批准历史及已创建业务数据。
- 单一长期顾问；名称、内置/自定义风格、系统提示词均可编辑。悬浮入口可拖动，窗口可拖动、缩放、最小化/最大化、左右/底部停靠。
- 对话使用当前获准相关摘要、权限安全历史与只读信息查询。任务、课程/计划块、睡眠/运动、事件日期/事务、报告批注、定时任务、自主设置、知识库卡片及技能备注使用固定白名单工具。
- 所有业务修改先生成预览；√ 核对快照后提交，× 不修改业务数据，✏ 编辑后重建预览。过期快照拒绝应用，不覆盖后来手动修改。
- 报告 AI分析含「顾问批注 / 引用至顾问 / 复制提示词」三栏。未安装时前两栏灰化；引用可选日期及板块，保持不可变。批准批注后显示分块红笔与顾问评分，汇总保存全部历史及旧手动批注。
- 独立 once/daily/weekly 定时任务与自主行动分开；自主默认关闭，初始 60 分钟、09:00–22:00，可配置能力、频率、条件、事件、预算，无隐式每天四次上限。
- Windows 应用内置模型请求和后台分析，凭据使用当前 Windows 用户 DPAPI 加密；关闭应用即停止。纯网页凭据仅驻留页面会话，关闭或刷新后重新输入；Android 保留 Keystore/AES-GCM 与 WorkManager。后台只生成回复/预览，不绕过批准直接改业务数据。
- 六家 API 厂商与本地/自定义接口：OpenAI、Anthropic、DeepSeek、Z.ai/国内 BigModel、Google、OpenRouter；Ollama、LM Studio、vLLM 及兼容接口。模型可发现或手填，连接可测试和断开，账户统计有支持范围与来源标识。
- 系统本地音色播报、需同意的浏览器识别、用户自接 STT 模型。STT 单独凭据不借用主模型 key；一次同意绑定本次录音开始时的端点，不持久化。关闭识别、取消或卸载会释放麦克风并取消转写。

## 页面意见落地

1. 学习日志移至今日任务下方，桌面左右列拉齐；添加任务「+」居中。
2. 新数据默认事件日期为空，已有用户日期保留；编辑标题改为「事件日期倒计时」。
3. 报告周期选择器统一样式；移除指定的学习/睡眠冗余解释和目标建议。
4. 报告 AI分析、分块红笔与批注汇总已接入真实顾问流程。
5. 时间表示例重做为明确标注的「样例 · 大学学习与生活周计划」，含课程、项目、自习、运动等卡片，不注入正式用户数据。展示入口 `web/demos/timetable-layout-demo.html`。
6. 插件中心新增实际 AI 顾问及安装后的设置入口；知识库/技能树安装状态也控制实际入口。Windows 知识库使用独立隔离窗口，没有 opener、Node 或模型 IPC，重载后仍可返回原应用；不开放任意本地文件。

## 首次使用（Windows 应用）

1. 在资源管理器打开 `E:\Projects\知星MindStellar\desktop\dist\MindStellar-win32-x64`，双击 `MindStellar.exe`。保留整个目录，不要单独移动 EXE；不需要安装 Node 或启动助手。本轮是未签名本地构建，不是安装器或公开发行版本。
2. 设置 → 插件 → 安装 AI 顾问 → AI 顾问设置 → 模型连接。选择 OpenAI 和 ChatGPT 套餐，点击 `Continue with ChatGPT`，在官方系统浏览器页面自行授权；应用会接收回调、读取可用模型并测试连接。真实账户和产品准入未验收，具体资格以官方结果为准。
3. API Key 路径：选择厂商/地区/协议，填模型或获取列表，把 key 仅填在密钥输入框，点击「应用设置」或「保存连接」，再测试连接。保存不等于已连接；401/403、授权失效或测试失败不会保留绿灯。提交后密钥输入框清空，不要把 key 发到聊天或截图中。
4. 打开悬浮按钮发消息，例如「给我创建一个数学复习任务」。预期先出现预览，今日任务尚未改变；点击 √ 后才出现任务。也可在报告 → AI分析选择批注或引用。
5. 自主行动和系统提醒默认关闭，需要分别明确开启。Windows 保持应用打开或最小化时运行后台，关闭即停止；电脑睡眠和系统调度不保证精确时刻。断开/卸载清除应用内本地凭据；无法确认远程撤销时，仍需到厂商管理页处理。

仍需纯网页时可直接打开 `web/知星MindStellar-v1.0.html` 使用 API Key；密钥仅存在本次页面会话，受 CORS/HTTPS 限制，不能独立完成订阅登录。浏览器与 Windows 应用数据不自动迁移；切换前先导出备份，再在目标应用导入。旧助手凭据未被自动导入，也未删除用户系统目录中的旧凭据。

自定义 STT：先保存模型连接，再在语音设置选择模型识别，填写转写完整端点、模型及独立 STT key；录音前需同意。Windows/Android 的 loopback 都指各自设备自身，不是 PC 的 LAN 地址。

## 安全与审查闭环

- 密钥不进入网页状态、localStorage、备份、日志或模型上下文；配置向凭据端口仅发送白名单字段。跨厂商、端点、协议或地区不沿用旧密钥。
- 配置前先持久化非秘密 `connection.cleanupRequired`。配置结果不确定或主数据提交失败且撤销失败时保留标记，阻止假「已卸载/无凭据」；确认撤销且成功保存后才清除。
- 历史继承实际送入模型的全部业务类别；撤权后不重放含该类别的旧回复。批注与运动提案向模型只发送权限投影，完整本地快照仍保留作预览及冲突检查。
- 原生保存前后均检查请求代次；取消期间保存的旧提案不能发布，磁盘恢复为当前数据。恢复、顾问提交共享串行队列，迟到写入不能抹掉手动记录。
- 背景结果先成功提交主数据再 ack；自主工具取全局与自主能力交集。仅独立任务成功生成稳定 job.executed，NO_ACTION 静默，无反馈循环。
- HTTPS DNS 所有答案先检查并固定数据连接到获准 IP；保留系统证书信任与正常主机名校验，拒绝重定向、私网和 metadata。Android 窄 XML 仅允许 localhost/127.0.0.1 无凭据明文，不开放 LAN。
- 独立源码复审已关闭原窗口/传输/原生边界与主线隐私、撤销故障阻断；不等于实体设备或真实厂商安全认证。

## 2026-10-07 历史验收

以下都是实际执行记录，不用旧快照或零测试代替验收。

| 命令 / 检查 | 结果 |
| --- | --- |
| `cd web; node --test --test-reporter=spec --test-concurrency=2 tests/*.test.mjs` | 最终 369/369 GREEN，0 failed/cancelled/skipped，150497.0781 ms，exit 0；包括知识库静态入口回归 |
| `cd mobile; node --test --test-reporter=spec tests/*.test.mjs` | 90/90 GREEN，0 failed/cancelled/skipped，290904.6282 ms，exit 0 |
| `cd web; npm run build` | 成功；workspace 759.0 KB，管理 148.7 KB，导入 4.4 MB |
| `cd mobile; npm run build` | 成功；36 modules；classic script 与 >500 KB chunk 警告保留，不是构建错误 |
| `cd mobile; npx cap sync android` | 成功，www 同步至原生 assets，4 个 Capacitor 插件 |
| `cd mobile/android; .\gradlew.bat :app:compileDebugJavaWithJavac --offline --console=plain '-Pandroid.builder.sdkDownload=false'` | 资源同步后 BUILD SUCCESSFUL in 2s，94 tasks（12 executed / 82 up-to-date），exit 0；此前 TLS Java 已实际重编译；未 assemble APK |
| 六份 web/mobile runtime 脚本与知识库/Logo 资源 | 已同步；脚本 SHA-256 一致 |
| 正式页面，桌面 1280px 与手机 390px，模型/原生端口夹具 | 无运行异常；实际布局视口 375px，窗口 right=367，√ bottom=485 可见；无横向溢出；预览前任务 0，批准后任务 1；报告红笔 1 |

关键 RED → GREEN：权限投影/历史继承、迟到配置/轮询、STT 参数/一次同意/取消、busy 报告引用、job.executed、TLS 连接绑定、原生保存时取消，以及首次配置失败后的撤销保护。完整分项命令见领域、窗口、原生和厂商支持报告。

首次本轮 web 全套曾 366 passed / 1 cancelled，样例页 CDP 关闭时应答未到；单项重跑通过后，补了 socket close 拒绝未完成请求的测试收尾处理，下一完整套 369/369 通过。没有放宽产品断言或删除测试。

正式截图位于获准 visualizations 的 `ai-advisor-oct7`：`learning-desktop.png`、`settings-desktop.png`、`advisor-preview-desktop.png`、`advisor-preview-mobile.png`、`report-redpen-desktop.png`、`report-analysis-desktop.png`、`timetable-sample-desktop.png`、`timetable-sample-mobile.png`；已逐项检查。最终正式浏览器夹具再次通过，任务批准 1、红笔批注 1、无横向溢出、0 runtime exceptions；样例标题明确含「样例」。截图和协议测试使用隔离本地夹具，不是用户账号。

## 未验证及限制

- 未提供真实 API/STT key，厂商模型、余额、付费 STT 尚未用用户账号实测；不承诺所有模型均支持所有工具/协议。订阅与 API 额度分离，未取得正式第三方登录资格的路径明确说明限制，不借用 Codex/Claude 登录状态。
- Android Keystore、系统权限、实体麦克风、OS 通知、页面关闭/设备重启/强制停止及厂商联网仍需真机验收。WorkManager 调度可能延迟；不承诺精确时刻或 force-stop 后继续。
- Android 平台可能先建立一个随后被丢弃的 TCP socket；TLS/HTTP/凭据使用固定获准 IP，但不承诺零未审查 TCP 探测。不能把纯 JVM 夹具当作实际 Android HTTPS 端到端证明。
- 原生模型列表暂读首个列表页，可手填；无通用图片多模态/streaming。自定义 STT 使用 OpenAI transcription 兼容 multipart，不自动支持任意私有协议。
- 知识库复用现有页面；其既有 PDF 预览仍依赖原 CDN，不宣称本轮已把整个知识库改为离线 PDF 阅读器。
- 不支持任意第三方插件下载/商店、云账号同步；当前连携为现有知识库卡片/技能备注接口。

设计契约：`docs/ai-advisor-design.md`。分项：`docs/ai-advisor-domain-report.md`、`docs/ai-provider-support.md`、`docs/ai-advisor-window-report.md`、`docs/ai-advisor-native-report.md`。

## 2026-10-07 顾问重制与全局绿色修订

本节对应用户后续批准的 `docs/ai-advisor-ui-redesign.md` 与实施计划，覆盖上文较早快照。主题主色改为 #53B559，浅底文字使用深绿，米白背景与既有页面结构保留。

已实现：圆形入口与原点动画、边缘拖动停靠、图标输入、会话与独立草稿、内部资料与受限 UTF-8 文件附件、六类设置标签、独立风格提示词、右下应用与离开提示、白名单中文错误、真实余额/同口径限额比例及陈旧读数。Windows 本机助手已加入官方 ChatGPT 动态注册、JWT 验证、DPAPI 存储、账户选择、刷新与撤销；Android 订阅明确不支持，不复用桌面令牌。

本轮主回归（独立审查前）：

| 命令/检查 | 实测 |
| --- | --- |
| `npm test --prefix web` | 391/391，0 failed/cancelled/skipped，190194.5952 ms；`tmp/ui-web-final.log` |
| `npm test --prefix mobile` | 90/90，0 failed/cancelled/skipped，292301.573 ms；`tmp/ui-mobile-final.log` |
| `npm run build --prefix web` | 成功；workspace 808.7 KB |
| `cd mobile; npm run build; npx cap sync android` | 成功；原有 classic-script 与大 chunk 警告保留；`tmp/ui-mobile-build.log` |
| 正式页面 976×676、390×844 | 无横向溢出、Logo 全部加载、0 runtime exceptions；`tmp/advisor-ui-qa/` |
| 移动端 www 构建产物 390×844 | 0 exceptions，无横向溢出，计算主色 #53B559；`tmp/advisor-ui-qa/mobile-built-*.png` |
| 6 份 runtime JS | web、mobile/public、www、Android assets SHA-256 全部一致 |

未执行真实 ChatGPT/API/STT 账号和实体 Android 验证；没有生成 APK、提交、推送或发布。当前 npm audit 报告原有 exceljs → uuid 两项 moderate（jose 不在漏洞列表），没有擅自升级既有依赖。独立审查及其修正以 `docs/ai-advisor-ui-execution.md` 的最终记录为准。

### 最终审查后验收（覆盖上述审查前快照）

独立审查的五项 Important 问题均已修复：插件卸载后的历史隐私、深色系统下浅色对话气泡的可读性、异步保存错误标记新草稿为已保存、跨会话迟到语音、跨会话提案显示。对应回归均经历 RED→GREEN；密钥仍在提交时立即清空，失败不恢复到表单。

| 检查 | 最终实测 |
| --- | --- |
| Web `npm test` | 410/410，0 failed/cancelled/skipped，187324.7748 ms，exit 0；`tmp/ui-postreview-web-final.log` |
| Mobile `npm test` | 90/90，0 failed/cancelled/skipped，283447.9787 ms，exit 0；`tmp/ui-postreview-mobile-test.log` |
| Web build / mobile build / `npx cap sync android` | 全部 exit 0；workspace 812.3 KB；移动构建 7.94s，同步 1.424s |
| 资源 SHA-256 | 41 个共享模块匹配；6 份 JS、知识库 HTML、2 份 Logo 在 web/public/www/Android assets 匹配 |
| 更新后的正式与 www 浏览器截图 | 976×676 / 390×844，无横向溢出、无图标加载失败、无 runtime exceptions；主色 #53B559，应用按钮实测 48×48 圆形 |

完整 Web 首次审查后运行曾 408/410；修正测试对页面刷新和窗口动画的等待条件后，重新完整运行得到上述 410/410，未放宽断言。详细过程与判断保留在执行记录中。

上面的 2026-10-07 验收当时使用 Windows 本机助手；此架构已由 2026-10-08 的内置应用取代。当前 ChatGPT 订阅授权仅 Windows 应用实现，Android 保留 API/本地模型路径。真实账号、付费调用、产品准入及实体 Android 仍未验收；无可核实额度时不显示虚构数值或比例。本轮官方素材的来源与商标限制见厂商支持说明，没有生成 APK 或发布版本。
