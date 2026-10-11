# 全局顾问窗口实施记录

依据 `docs/ai-advisor-design.md`（Q1–Q12 已批准）。无 Git，不提交或发布；禁止子代理，只写四个 owned_paths。

## 计划与边界

- [x] 窗口生命周期、不可变引用、真实消息、安全渲染、位置与尺寸、停靠、键盘/指针：先运行浏览器失败测试，再实现。
- [x] 异步发送/取消/错误，提案 before/after、批准/取消/JSON 编辑：先失败，再实现。
- [x] 浏览器识别的逐次显式同意、自定义 STT 录音、流与卸载清理、播报：先失败，再实现。
- [x] 执行本模块与 web 全回归；全回归存在外部卡住/超时，不宣称全项目 GREEN。

接口消费 `api.getData()` 的 `state.aiAdvisor`，异步 `updateData(mutator)` 仅保存非秘密 window；业务决策交给 API。测试有自己的完整 fixture，不依赖其他工作者的 defaults。测试使用共享 Chrome helper（只读），HTTP 只绑定 127.0.0.1，页面在内存提供，不写 HTML。

原生普通工具启动被 ACL 阻止，使用受控 elevated 执行；所有源码编辑仍通过 apply_patch。按用户限制不创建额外计划/ledger/worktree，不启动 reviewer 子代理，以本报告保存进度并自行复核。

## 验证

统一模块命令（项目根目录）：

```powershell
node --test --test-concurrency=1 web/tests/ai-advisor-window.test.mjs
```

| 轮次 | 真实 RED | 真实 GREEN |
| --- | --- | --- |
| 窗口/引用/消息/指针与布局 | 0 pass / 7 fail，缺少 initializer | 7 / 7 |
| 异步聊天与提案 | 7 pass / 5 fail，缺少发送与提案 UI | 12 / 12 |
| 语音与清理 | 12 pass / 8 fail，缺少语音 UI | 20 / 20 |
| 主线程字段适配 | 定向 0 pass / 2 fail，stt.mode 和 advisorName 未读 | 全模块 22 / 22 |
| 自审边界 | 定向 2 pass / 4 fail，贴底最小化/模型同意/编辑保留/async stop | 全模块 28 / 28 |
| 领域 approved 结果标签 | 定向 0 pass / 1 fail，错误写成等待执行 | 全模块 29 / 29，exit 0 |
| public submit / approved 精确标签 / 失败历史即时刷新 | 全模块 28 pass / 6 fail，exit 1 | 全模块 34 / 34，exit 0 |

字段适配 RED 命令：`node --test --test-concurrency=1 --test-name-pattern='configured voice|configured advisorName' web/tests/ai-advisor-window.test.mjs`。

自审 RED 命令：`node --test --test-concurrency=1 --test-name-pattern='bottom dock stays|model recording without|proposal editor draft|async stop rejection|dragging the window|optional window' web/tests/ai-advisor-window.test.mjs`。

approved RED 命令：`node --test --test-concurrency=1 --test-name-pattern='domain-approved' web/tests/ai-advisor-window.test.mjs`。

使用真实 headless Chrome、真实 DOM/layout、CDP mouse pointer capture；280×360 不溢出。外部顾问 API 与 SpeechRecognition/MediaRecorder/麦克风是本文件自身 fixture，不依赖 domain defaults。没有真实远程识别、实体麦克风或厂商调用验证。

## 字段/API 契约（以后续主线程确认优先）

- `config.advisorName`：顾问标题，用 textContent；先前讨论的 `sttMode` 方案已撤回。
- `config.voice`：`enabled/voiceURI/rate/pitch/stt`；`stt:{mode:'off'|'browser'|'model',consent,provider,model,baseUrl,protocol,region}`。UI 读取 stt.mode/consent；音色、语速、音调与 enabled 的播报策略由 `api.speak` 执行，UI 不创建另一套系统音色选择器。可选 voice.language，缺省 zh-CN；region 不当作语言。
- 浏览器识别始终展示远程音频说明并逐次等候同意，即使保存 consent=true 也不静默启动。model 在 consent=false 时等待本次同意；true 时仅主动点按钮才请求麦克风。
- 聊天窗口中的 browser/off 方式选择是本次临时覆盖，不写 config；model 仅在持久 model 模式、endpoint 与 STT model 均已配置时可用，否则禁用并提示到顾问设置完成配置。持久设置由主线程 settings 负责。识别文字填入草稿，不自动 send。
- `messages[]:{id?,role,text}`，只读 text（服务可兼存 content），角色和正文真实渲染；不用 innerHTML。
- `proposals[]:{id,status,tool,args,before,after,summary,createdAt}`；前后快照独立有标题、格式化 JSON 与 summary。pending 才能操作；Promise resolve 本身不更改状态，重读 API 数据。领域 `approved` 意味着数据已提交完成，显示精确标签 `已应用 · 用户批准`，不写等待执行；`pending` 不显示成完成。
- `window:{x,y,width,height,dock:'none'|'left'|'right'|'bottom',maximized,minimized,launcher:{x,y}}`，CSS px。前四项保留浮动几何，停靠/最大化显示不覆盖它们；恢复即取消停靠。缺省/非法数字使用安全默认值；小屏仅夹取显示边界。
- `getData()` 返回 `state.aiAdvisor`。`updateData(mutator)` 异步，mutator 收到顾问子状态，可原位修改并返回它；UI 仅更新 window，保留其他字段。
- `send(text,references)` 的 references 数组和快照冻结；`decide(id,'approve'|'cancel')`，`editProposal(id,args)` 只接收解析过的 JSON 对象，拒绝数组/null/prototype 污染键，不执行代码。
- `transcribe({audio:Blob,remoteConsent?})`：MediaRecorder 采集后停止所有 tracks，再调用 API。持久 consent=false 时，显式同意本次录音后仅随该次请求传 `{remoteConsent:{granted:true,mode:'model',endpoint}}`；endpoint 在开始录音时从 `voice.stt.baseUrl` 捕获，不持久化此授权。浏览器路径：真正 SpeechRecognition 完成后调用 `transcribe({browser:{text,language}})`；API 返回 string 或 `{text}`。浏览器分支不得再发送音频或创建第二次识别。
- `speak(text)` 与 `stop()`；stop 支持同步或 Promise，拒绝被 onError 捕获。取消/关闭/卸载/销毁使迟到结果失效，录音取消丢弃 blob；权限迟到返回 stream 时立即关轨。
- 唯二可选 API 扩展：`onError(error)` 与 `updateWindow(snapshot):Promise<void>`。后者存在时替代 updateData 持久几何，不包含聊天、凭据或其他配置。
- 导出 `initializeAdvisorWindow(api)`；返回 `{open({reference?,text?}),submit({text?,reference?}),render(),setInstalled(boolean),dispose()}`。初始未安装；宿主调用 setInstalled(true) 显示 launcher，false 清除 DOM 并 stop；dispose 幂等，保留所有持久历史。

## 自审、限制与主线程交接

使用 verification-before-completion 核验真实结果；按禁止子代理的要求自行 review，没有独立 reviewer。自审复现并修复四项边界，均 RED→GREEN。安全性仍由领域层在批准时重验快照/权限，UI 不直接改业务状态，不接触凭据，不宣称取消已回滚此前完成的业务事务。

方向键移动/缩放 10px、Shift 微调 1px；原生按钮/停靠 select 可键盘操作；Escape 关闭并回 launcher 焦点。指针支持 capture、cancel/lostcapture；拖 launcher 不误触 click，拖标题到左/右/底边停靠。窗口为非模态，不锁定工作区焦点。

提案内容未改变时的 render 保留未保存编辑与焦点；提案数据自身变更时按最新快照重建编辑界面。主线程需在状态变化后调用 render，并实现 API 的真实取消/领域冲突检查、安装/卸载确认和安全凭据撤销。这里只处理 UI 生命周期，不发明新的安装服务。

仅直接编辑四个 owned_paths；未修改共享 helper、HTML、bundle 或其他模块；未提交/发布、未派子代理。普通 apply_patch 写入失败后，全部补丁由 elevated node 用 UTF-8 base64 解码调用 `codex.exe --codex-run-as-apply-patch`。

## web 全回归（并行开发快照，不是最终集成验收）

实际执行了 `web/package.json` 相同命令（cwd=web）：`node --test --test-concurrency=2 tests/*.test.mjs`。只在内存聚合输出。两个文件级进程数分钟无终止，本次核验其 parent/PID 后仅停止本次 run 的 ai-companion/ai-report-analysis 子进程让 runner 继续，未终止其他人的进程。

对上述两文件有界复测（cwd=web）：`node --test --test-concurrency=1 --test-timeout=30000 tests/ai-companion.test.mjs tests/ai-report-analysis.test.mjs`，exit 1，17 tests：14 pass / 1 fail / 2 cancelled。失败为 `provider normalization accepts settings maxTokens but rejects exact secret fields`，`secret_in_config`（非 owned 的 ai-provider-catalog.mjs）；两文件均触发 30 秒 file-level timeout。报告范围内的 11 个 report-analysis 行为测试均通过，但文件仍超时；不把它称作完整通过。

未改这些外部模块/测试，也未清理测试自动产生的共享 helper/companion 临时目录。最后剩余 `data-management.test.mjs` 子树在 timeout 后仍不退出，核实 parent/PID 后只结束本次该子树及它的测试浏览器。taskkill 有一条已不存在进程提示，但已验证的 Node/Chrome 子树停止，runner 随后 exit 1。

原始完整命令得到 251 tests：237 pass / 12 fail / 2 cancelled，duration 933222ms。含三个停滞测试子树的人为终止，且模块在并行开发中有变化，因此这只是被打断的回归快照，**不是完整 GREEN，也不是最新集成快照**。逐项非成功记录：

1. `triggers are pure, deterministic and off by default` — 缺 evaluateAdvisorTriggers。
2. `interval trigger respects window, last activity, seen keys and installation` — 同上。
3. `configured watched events at maximum frequency are deduplicated, with no daily four-run cap` — 同上。
4. `daily goal 40 percent condition observes today focus data and the 16:30 boundary` — 同上。
5. `once, daily and weekly jobs run with autonomy off and outside autonomy hours; never mutate run state` — 同上。
6. `editable style, connection metadata and launcher survive normalization without credentials` — supportive 得到 undefined。
7. `timer.ended and job.executed are independent subscribed event triggers` — Unknown arguments.events。
8. `tests/ai-advisor-settings.test.mjs` — file-level exit 1；聚合输出未给进一步原因。
9. `secrets, upstream errors, subscription auth and endpoint switching never leak or bypass policy` — 500 != 400。
10. `pure background projection respects category permissions and is trigger-evaluator compatible` — background behavior not implemented。
11. `closed-page scheduled chat persists a minimal encrypted snapshot and queues preview results only` — 404 != 200。
12. `keyboard tab navigation stays usable and dialogs fit main global CSS on desktop and mobile` — annotate != reference（后续有界复测该行为通过，但文件 timeout）。
13. `late templates cannot replace edited prompts or a newer dialog session` — 60 秒 timeout（后续有界复测该行为通过，但文件 timeout）。
14. `backup file over 30 MB is rejected before text read; exactly 30 MB remains importable` — 60 秒 timeout。

这些结果没有授权修改其他模块；由主执行者在最新集成状态重新跑 web 全回归。上一轮 focused UI 29/29、0 fail、0 cancelled、0 skipped。上一轮额外语法检查三个命令均 exit 0：`node --check web/modules/ai-advisor-window.mjs`、`node --check web/modules/ai-advisor-window-styles.mjs`、`node --check web/tests/ai-advisor-window.test.mjs`。

## public submit 小范围接口修正

宿主可直接调用 `await windowUI.submit({text,reference})`：先通过现有 open 填入文本和不可变独立引用，再立即走既有 send/perform。成功无需再次点击；UI 显示 busy 与停止按钮，取消调用既有 `api.stop()`，不要求修改 service 或 runtime 绕过 UI。

- 返回 `Promise<void>`，不返回模型回复或成功标志。保留既有 perform 的错误处理：服务发送失败不向 caller 重抛，UI 显示错误并保留草稿/引用，调用可选 `api.onError`。
- 本段记录前一轮行为；busy 的静默无操作已被后文“语音撤权与 busy 报告交接”修正替代。当前 busy submit 展开窗口、保留独立待发送草稿并返回 `{status:'queued',draftId}`，不覆盖正在发送的草稿或引用、不自动发送。非 busy 空白文本不发送，未安装/卸载/销毁后不启动工作。
- 取消使迟到完成/错误不再更新 UI；Promise 仍随原 API 请求结算，实际请求中止由 `api.stop()` 负责，不宣称取消已回滚完成的业务修改。
- 发送/提案操作失败后先重新读取并显示服务已保存的 messages/proposals，再呈现错误；保留原历史与 tool 失败记录，failed 提案不显示批准/取消/编辑动作。
- approved 精确标签改为 `已应用 · 用户批准`，既有 before/after 与历史保持显示。

只修改 `web/modules/ai-advisor-window.mjs`、`web/tests/ai-advisor-window.test.mjs`、本报告；styles 未改，未改 service、HTML、bundle、共享 helper 或其他模块。新增五项测试并加强既有 approved 标签断言，严格先 RED 再实现。

本次唯一测试命令（cwd 为项目根目录）：

```powershell
node --test --test-concurrency=1 web/tests/ai-advisor-window.test.mjs
```

RED：34 tests，28 pass / 6 fail / 0 cancelled / 0 skipped，exit 1；四项 public submit 缺失、一项 approved 标签、一项失败历史未即时刷新。

GREEN：34 tests，34 pass / 0 fail / 0 cancelled / 0 skipped，exit 0，duration 5322ms。真实 Chrome DOM 测试，顾问 API 仍为本测试自己的 fixture，未进行真实厂商调用或 runtime 集成回归。本次没有运行全 suite，以上全回归记录仅为上一轮历史；最终集中回归交由主执行者。本次修正到此交接，不自动开始额外工作。

## 390px 经典滚动条与移动端提案操作栏修正

本轮中止追加只读审评，按主执行者明确指定的方案做两项 owned window 视觉修复。使用 TDD、systematic-debugging 与 verification-before-completion：先复现真实浏览器矩形错误，再最小修改，最后以新命令和截图核验。未派子代理；窗口独立审评交由主执行者安排未实现窗口的 reviewer。

- 几何统一优先读取 `document.documentElement.clientWidth/clientHeight`（正数），不可用时分别回退 `window.innerWidth/innerHeight`。初始 launcher、显示夹取、拖动/缩放、边缘停靠、最大化/最小化全部消费同一 viewport；持久 `window` 形状与浮动几何恢复语义不变。
- pending 的 √/×/✏ 操作栏紧接标题与状态/工具信息行，置于全部 before/after 标题和 JSON 之前。状态/工具名采用可换行的紧凑行，避免 390px 视口变窄后输入区换行遮挡动作。完整格式化快照、JSON 安全编辑、保存仅刷新预览、批准/取消语义和失败历史均保留。未做可选配色变更。
- 仅修改四个 owned 文件：`web/modules/ai-advisor-window.mjs`、`web/modules/ai-advisor-window-styles.mjs`、`web/tests/ai-advisor-window.test.mjs`、本报告；所有源码/文档编辑由 elevated Node 解码 UTF-8 base64 调用 `codex.exe --codex-run-as-apply-patch`，普通入口因 reparse point 失败。未修改 HTML、bundle、共享 Chrome helper、service 或其他模块。

### 本轮真实命令与结果

cwd 为 `E:/Projects/知星MindStellar`。新增 4 项真实 headless Chrome 测试：经典主 CSS 的浮动/三边停靠/最大化/最小化/恢复夹取、launcher 可见性与键盘持久夹取、无 client 尺寸时回退、长 before/after 下操作栏可见/可命中/DOM 顺序与编辑保存。

先写测试，仅执行下列命令确认 RED，尚未改实现：

```powershell
node --test --test-concurrency=1 --test-name-pattern='classic main CSS at 390|geometry falls back' web/tests/ai-advisor-window.test.mjs
```

RED：4 tests，1 pass / 3 fail / 0 cancelled / 0 skipped，exit 1。实际 `innerWidth=390/clientWidth=375`；旧窗口 right=382，launcher right=390；长快照使批准按钮 y=18675。fallback 用例原本通过。

首次最小修改后 owned 文件复测 37 pass / 1 fail，exit 1：窗口宽度修正后输入控件换行，批准按钮 bottom=502 仍超出输入区起点 y=489。保留断言，收紧状态/工具名排版后，同一新增命令 4/4 GREEN。

最终 fresh 验收命令（仅此 owned 测试文件，同时刷新截图）：

```powershell
$env:ADVISOR_WINDOW_SCREENSHOT_DIR = 'C:\Users\Administrator\.codex\visualizations\2026\08\10\019feaa7-9611-7a42-bec8-8f39ec2af28e'
node --test --test-concurrency=1 web/tests/ai-advisor-window.test.mjs
```

GREEN：38 tests，38 pass / 0 fail / 0 cancelled / 0 skipped，exit 0，duration 5437ms。实测窗口 `{x:8,y:100,width:359,height:580,right:367,bottom:680}`；launcher `{x:327,y:796,width:48,height:48,right:375,bottom:844}`；布局视口为 375×844，浏览器 innerWidth 为 390。首个 pending 卡片保留前后各 100 行完整 JSON，批准按钮 y=452/bottom=485，滚动正文 bottom=489，输入区 y=489；√/×/✏ 均通过真实 `elementFromPoint` 命中、无需滚动且阅读/键盘顺序早于 JSON，完整参数编辑可聚焦并保存，未隐式批准。

### 新截图与验收边界

截图由未改动的共享 Chrome helper 产生，仅写入获准的 visualizations 产物目录，未新增项目文件：

- `C:/Users/Administrator/.codex/visualizations/2026/08/10/019feaa7-9611-7a42-bec8-8f39ec2af28e/advisor-window-390-clamped.png`
- `C:/Users/Administrator/.codex/visualizations/2026/08/10/019feaa7-9611-7a42-bec8-8f39ec2af28e/advisor-launcher-390-clamped.png`
- `C:/Users/Administrator/.codex/visualizations/2026/08/10/019feaa7-9611-7a42-bec8-8f39ec2af28e/advisor-proposal-390-actions.png`

已查看窗口与提案截图。夹具在内存加载当前正式 HTML 的真实内联 CSS，并以长页面形成真实经典滚动条；只加载 owned 两个模块，顾问 API/业务数据仍是独立 fixture。这不是正式整页 runtime/bundle 的集成验收。接口无新增或变更，既有 `submit/open/render/setInstalled/dispose` 与 API 契约不变；未测试真实厂商/实体麦克风，不宣称服务取消或业务事务已被本轮重新验收。

本轮没有运行全 suite、没有构建、没有提交/发布；主执行者需按其写权限更新集成 bundle，并在正式 390px 页面验收后做最终代码冻结。本轮到此停止，不自动恢复其他审评或追加开发。

## 语音撤权、一次同意、真实 service 契约与 busy 报告交接

主执行者提供独立审评后的具体问题并授权解除 owned window 冻结；本轮仅修语音生命周期/一次同意/model 选择器与 busy submit，不改既有几何或提案操作栏布局。依旧使用 TDD 与调试/验收技能，禁止子代理与全 suite；主执行者负责 service 的 alias/allowedOnce 校验，本窗口未修改 service。

### 当前行为与接口

- 活跃识别/录音/转写保存开始时的 STT policy。render 在 mode（含 off）/consent/endpoint/provider/model/protocol/region/识别语言变化时取消语音、卸载回调、关停全部 microphone tracks，并调用 `api.stop()`。已录完、麦克风已经关闭但 API 尚未返回的转写同样中止，迟到文本不填入草稿。语音事件与迟到麦克风权限也重核 policy。等待同意期间设置变化会清除同意框；旧同意按钮失效，不能授权新 endpoint。
- model 的“同意本次”只传递明确 boolean 控制，不持久化 consent：录音 START 捕获 endpoint 和 policy，唯一一次 onstop 调用 `api.transcribe({audio:Blob,remoteConsent:{granted:true,mode:'model',endpoint}})`。持久 consent=true 的主动录音沿用既有请求；false 的下一次录音仍需新同意。Blob 仍使用原本正确的 `audio` 字段，没有新增 audioBlob 或其他别名；浏览器仍传 `browser:{text,language}`，主 service 已兼容，不要求再发音频。
- 选择器不调用 configureStt、没有密钥/配置写入路径。仅当持久 `voice.stt.mode==='model'` 且 endpoint/model 非空时 model 可选；否则 option disabled，同时 title/操作状态提示去顾问设置配置。即使调用者程序性绕过 disabled option，也在请求麦克风前拒绝。持久 off 下仍允许本次 browser 选择，但始终需显式远程音频说明与同意。
- busy `submit({text,reference})` 立即展开/打开窗口，显示忙碌原因，在正文首部保留独立待发送草稿卡片；参考对象深复制/冻结，不更改或取消当前请求、当前 input 或 active 引用。返回类型更新为 `Promise<void | {status:'queued',draftId:string}>`，busy 分支明确返回 queued，而非无声完成。未安装/销毁仍无操作，非 busy 仍立即走原 send/perform，服务发送错误仍呈现 UI 而不向 caller 重抛。
- 请求结束/取消后，用户可载入或丢弃卡片；载入只替换当前输入/引用、不发送。若当前仍有未发送草稿（包括刚取消的活动请求），先将它保存在另一张待发送卡片，避免覆盖丢失。必须再点发送才调用 API；未新增自动队列执行。此待发送队列只在 UI 内存中，卸载/dispose/页面重载清除，**不是持久聊天历史**；未扩展 `state.aiAdvisor`、window 持久结构或 service 方法。

### 本轮真实 RED / GREEN

cwd=`E:/Projects/知星MindStellar`。先在 owned 测试增加 13 项用例，再运行：

```powershell
node --test --test-concurrency=1 --test-name-pattern='voice settings revocation|real service.*voice contract|real service selector|busy report handoff' web/tests/ai-advisor-window.test.mjs
```

最初一次运行包含 busy 夹具顶层 await 的 SyntaxError；先仅修该测试 async 包装，再以完全相同命令重跑，生产代码尚未改。有效 RED 为 13 tests：2 pass / 11 fail / 0 cancelled / 0 skipped，exit 1，duration 10061ms。两项已通过的是主 service 新兼容的 browser 文字路径（含持久 off）；其余真实复现配置改变未关麦、迟到权限开录音、一次同意未传递、转写 signal 未 abort、model/off 错选及 busy 最小化/草稿丢失，不将夹具错误当作产品 RED 证据。

实现后上述同一命令 GREEN：13/13，exit 0。随后仅运行 owned 全文件并刷新既有 390px 截图：

```powershell
$env:ADVISOR_WINDOW_SCREENSHOT_DIR = 'C:\Users\Administrator\.codex\visualizations\2026\08\10\019feaa7-9611-7a42-bec8-8f39ec2af28e'
node --test --test-concurrency=1 web/tests/ai-advisor-window.test.mjs
```

当前 fresh 结果：51 tests，51 pass / 0 fail / 0 cancelled / 0 skipped，exit 0。既有 390px viewport=375×844、窗口 right=367、launcher right=375、批准按钮 bottom=485/输入区 y=489 保持通过；三张既有截图已刷新，并查看提案截图。

### 真实 service 夹具与限制

owned 测试的本地 HTTP 服务只读提供 service/domain/transport/settings/catalog 及其健康/时间表依赖文件，仍不加载或修改正式 bundle/HTML，也未编辑共享 browser helper。`useRealVoiceService` 在真实 Chrome 中 import 当前 `createAdvisorService`；source/state/commit 使用本测试独立 fixture，只替换远程 STT transport 与实体录音/识别设备。

测试验证：browser 结果真正经 service 返回原文且远程 STT transport 调用为零；model consent=false 的真实 service 接受本次绑定授权、收到真实 Blob 时全部 tracks 已关，consent 仍 false 且无 remoteConsent 进入持久 state；下一录音再需同意；已录完待返回 STT 的真实 AbortSignal 在设置撤权后 aborted，迟到结果被忽略。busy 卡片保存了调用后被外部改变的原始引用，并覆盖成功结束、取消、显式载入/发送与旧草稿保留。

本轮仅改四个 owned 文件（window/sty/test/本报告），均通过用户许可的 elevated Node → UTF-8 base64 → Codex apply-patch；没有共享 service/native/companion 的实现变更，没有全 suite/构建/提交/发布/子代理。设备与远程服务仍是 fixture，未宣称实体麦克风、厂商 STT 或正式整页已验收；配置发生变化时宿主仍需按契约调用 render。此前 11 项 security findings 的独立验证仍等待主执行者 CODEFREEZE，不在本轮恢复。

### owned window CODEFREEZE 交接

收到主执行者最新 service generation/commit guard 更正后，未追加探索或生产修改，再执行上文定向命令：13/13 GREEN，exit 0，duration 2514ms；随后 `node --test --test-concurrency=1 web/tests/ai-advisor-window.test.mjs`：51/51 GREEN，exit 0，duration 6627ms，均 0 fail / 0 cancelled / 0 skipped。owned window 源码与测试在此冻结；全项目 fresh 回归与正式页验收交由主执行者，不自动开始其他审评。
