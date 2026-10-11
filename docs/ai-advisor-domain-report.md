# AI 顾问领域层实施与验收

依据：`docs/ai-advisor-design.md`（Q1–Q12 已批准）。执行方式：本会话本人实施；不派子代理，不创建 Git/worktree，不提交发布。只编辑本报告、`web/modules/ai-advisor-domain.mjs`、`web/tests/ai-advisor-domain.test.mjs`。

## 实施计划

1. 写真实行为测试并运行 RED：非秘密默认配置、分类信息读取、固定 function schema、所有业务工具、批准/取消/冲突、安全输入、触发器和 once/daily/weekly jobs。
2. 实现八个原契约导出和模型安全预览投影导出；健康操作复用现有验证与 mutator，课程复用 codec，计划块匹配 workspace 格式。
3. 跑 focused GREEN；按用户最新测试范围约束，只运行 owned domain 测试，最终 web/native 集中回归交主执行者。不修改 HTML、bundle 或其他模块。
4. 自审输入安全、权限撤销、历史不可变、重复触发与 jobs 独立性，记录最终接口、真实命令和限制。

## 验收关注

预览无副作用；批准时安装/能力/权限再次校验；并发修改不能被覆盖；密钥不进入默认值/上下文；任意 path、原型污染、未知插件、非法健康数据和报告 score/range 被拒绝。测试直接调用真实领域函数与实际健康/时间表代码，不 mock 实现。

状态：领域及本次 critical privacy 修复完成；最终 owned focused 57/57 GREEN，隐私专项 9/9 GREEN。用户最新指令要求只运行 owned domain 测试，已停止全 web 测试工作，不再重跑；最终集中回归由主执行者负责。下面的全套件记录仅为指令变更前已启动运行的历史证据，不作为当前项目状态或本次最终验收依据。

## 九个导出与调用契约

```js
createAdvisorDefaults() // 全新非秘密 aiAdvisor 数据，不写 state
normalizeAdvisorData(data = {}) // 新对象，补默认值、过滤凭据、保留历史
getAdvisorTools(config?) // [{type:'function',function:{name,description,parameters}}]
readAdvisorContext(state, config = state.aiAdvisor?.config) // 分类白名单上下文
projectAdvisorToolPreview(proposal, config) // NEW，纯函数：仅供模型的脱离本地快照的投影
proposeAdvisorTool(state, toolCall, {now = new Date(), id} = {}) // proposal 或立即只读结果
applyAdvisorProposal(state, proposal, {decision = 'approve', now = new Date()} = {}) // NEW state
evaluateAdvisorTriggers(state, {now = new Date(), events = [], seen = []} = {}) // trigger[]
createAdvisorJob(input, {now = new Date(), id} = {}) // 未加入 state 的 job
```

`toolCall` 使用 `{id?, name, arguments}`；arguments 可为 JSON 对象或 OpenAI 返回的 JSON 字符串。也接受 `args` 和 `function:{name,arguments}`。模型工具名为下划线格式；已知点号别名替换成下划线后匹配固定注册表，例如 `task.create`、`report.annotate`、`jobs.create`。不接受未知工具或任意 path/eval。所有 schemas 是 object，`additionalProperties:false`；嵌套参数也验证。

没有独立 query 导出：`information_read` 是真只读工具，通过 propose 的同一个入口立即返回按类别过滤的信息，不生成待批提案。getAdvisorTools 只依赖 config，不以调用它作为插件安装证明；propose/apply 才重新检查实际 state。

`proposal={id,status:'pending',tool,args,before,after,summary,createdAt}`。propose 不向输入 state 追加记录；主执行者可显式持久化待批提案。apply 批准时重算 args 的实际效果，拒绝相关业务快照冲突，绝不直接赋值模型或 UI 提供的 after。修改 args 可以编辑预览；建议 service 编辑后重新 propose。报告 range 与 before 在运行时冻结，经过 JSON 持久化后仍用快照比较拒绝 range 改写。批准/取消返回的新 state 记录 `approved|cancelled` 及 `decidedAt`，不删除既有其他提案历史。重复决定被拒绝。取消允许发生在插件已卸载之后，且不改任何业务对象。

所有其他 mutation 必须先 propose；批准再检查 `settings.plugins['ai-advisor'].status==='installed' && enabled===true`、config.capabilities、所涉数据权限、依赖插件和快照。整个 apply 操作失败不会部分修改输入。approved 表示业务变更已实际应用到返回的新 state，不是仅给予未来许可；主 service 仍须原子持久化成功后展示提交成功。

## 模型安全预览投影（critical privacy 修复）

确认的泄漏路径：exercise_* 的本地 before/after 为积分并发冲突检测保留完整 sp/spHistory，其中历史 reason 可含已完成学习任务名称；reportInputs 为报告冲突检测保留全部旧 aiAdvisor.annotations，包括不在当前权限内的 health/events 评论。直接发送 proposal.after 会将本地冲突数据当成模型上下文。

`projectAdvisorToolPreview(proposal, config)` 只返回新对象，绝不改变 proposal、config 或 state。返回形状为：

```js
{
  id, status, tool, createdAt, decidedAt?,
  before: {/* 该工具已授权、已知业务字段 */},
  after: {/* 同样的模型白名单投影 */},
  spDelta? // 仅健康获准的 exercise_*，after.sp - before.sp
}
```

不要把完整 proposal、原始 args、summary、before/after 或持久化的审批历史发给模型。helper 不复制 args/summary，也不转发未知字段、凭据或嵌套 proposal/reference。应始终显式传入最新完整 config：capabilities 缺失或撤销时 before/after 为 `{}`；permissions 只有逐项 `=== true` 才允许输出，没有 config 时关闭所有数据输出。未知工具、只读 information_read、不安全 JSON/原型输入拒绝；information_read 已直接使用 readAdvisorContext，不需此 helper。

报告 before/after 的 annotations 逐条检查已知 blockId、approved 状态、有效不可变日期范围、score 0–100，以及当前 block 对应权限：health → health，events → events，learning/goals/subjects/scores/tasks/logs → learning。未知 blockId 或无效记录不输出，所有附加 references/proposal 字段不输出。过滤针对整个历史集合，不只本次申请的块；因此 tasks-only 批次在 health=false 时也绝不输出旧健康评论。报告 data 再按当前权限及各类别已知字段投影，权限撤销后不会残留旧学习源数据。

learning=false、health=true 时，exercise_* 两侧仍含完整合法运动记录白名单，但没有 SP 余额、spHistory 或 reason，顶层 spDelta 保留新增 +2 或编辑/删除 0。learning 获准时才投影 sp 与已知 SP 历史字段。健康被撤销时该工具 before/after 均为空且没有 spDelta。spDelta 是提案效果差值，不代表已经实际提交；整体 status 仍决定 pending/approved/cancelled。

本地完整 SP/报告批注快照不删减，不以公开投影替代冲突基线。apply 仍使用原始完整 proposal，相关 SP 余额、SP 历史 reason 或任何旧批注的并发修改均导致冲突；批准与取消记录仍保留完整本地历史，切换权限不会擦除旧健康批注。

readAdvisorContext 原本没有直接输出 aiAdvisor.annotations/messages/proposals，不新增该历史出口。本次将 learning.dayRecords 收紧为原应用真实字段 systemScore/aiScore/aiScoreNote/goalSettled，并只保留有效日期键；嵌套历史 annotation/reference/proposal 被忽略。所有已知叶字段拒绝对象形式的夹带；结构化 weekRule 与知识卡复习 history 单独投影。知识卡 history 只含实际 `{at,rating,intervalDays}`，资源文件字节/data: URL/凭据仍不发送，原业务 draft 内的文件字段与历史不会删除。

reminder 只投影本次提案新增的提醒，不发送过去 activity。jobs 的 schedule/status/时间等已知字段可输出；这些无分类 provenance 的工具在任一类别关闭时保守省略 reminder.text 与 job.title/prompt，避免历史自由文本绕过分类权限。全部 26 个已注册 mutation 都有真实调用覆盖；混合 tasks/health 报告在两项都获准时保持完整合法预览。

主 service 接线：MODEL 工具结果只能包含 helper 返回值；本地 proposals 仍存原提案，批准时传原提案给 apply。主执行者可对任意 mutation preview 将 `Object.keys(readAdvisorContext(source, currentConfig))` union 入会话消费类别；此保守做法与 helper 兼容，但权限撤销后的会话过滤/历史继承仍由 service 实现。helper 没有 state，不能证明插件安装、连接、凭据或数据库事务，也不是授权/提交接口。

## 非秘密数据与完整 config

`state.aiAdvisor` 的根字段为 `version/config/messages/proposals/annotations/jobs/activity/usage/window`。安装标记仍在 settings.plugins，不移入 aiAdvisor。

```js
config: {
  advisorName: 'AI 顾问',
  provider: 'openai', providerId: 'openai',
  model: '', baseUrl: '', protocol: 'openai', region: 'global',
  style: 'supportive', customStyles: [],
  systemPrompt: '你是知星 MindStellar 的长期学习顾问。尊重用户选择；修改业务数据前必须生成提案，只有用户批准后才能提交。',
  authMode: 'api-key', maxTokens: 2048,
  connection: {configured: false, credentialStored: false, status: 'disconnected', models: []},
  notifications: {enabled: false},
  capabilities: [/* 本报告 27 个固定 function.name */],
  permissions: {learning: true, timetable: true, health: true, events: true, plugins: true},
  autonomy: {
    enabled: false, intervalMinutes: 60, frequency: 'interval',
    timeWindow: {start: '09:00', end: '22:00'},
    events: [], conditions: [],
    capabilities: [/* 同固定工具白名单 */],
    budget: {maxRunsPerDay: null, maxTokensPerDay: null}
  },
  voice: {
    enabled: false, voiceURI: '', rate: 1, pitch: 1,
    stt: {mode: 'off', consent: false, provider: '', model: '', baseUrl: '', protocol: 'openai', region: 'global'}
  }
}
usage: {inputTokens: 0, outputTokens: 0, totalTokens: 0, daily: {}}
window: {
  x: null, y: null, width: 440, height: 600,
  minimized: false, maximized: false, dock: 'none',
  launcher: {x: null, y: null}
}
```

style/customStyles/systemPrompt/authMode/maxTokens/connection 与 launcher 均保留用户设置。只有 providerId 的旧输入填充 provider；两个字段冲突时 provider 优先，然后把 providerId 同步为 provider。connection 仅为非秘密 UI/运行状态：它不是凭据，也不能替代 transport 的真实连接检查。defaults 不包含密钥。normalize 递归剥离 apiKey/api_key、key、token、session/access/refresh token 的 camelCase/下划线/连字符别名、credential(s)、authorization、password、secret/key、sttApiKey、usageApiKey；credentialStored 等布尔状态不会被误删。不能依靠领域层辨识用户自由文本中主动粘贴的秘密，service 仍不得把密钥写入聊天/日志/配置。

## 工具字段与真实数据目标

表中 update 字段均为可选 patch；id/index/planId/blockId 是必需定位符。创建必需字段在说明中标出；严格完整 schema 可直接由 getAdvisorTools 读取。

| function.name | 参数与目标 |
| --- | --- |
| information_read | categories? 为 learning/timetable/health/events/plugins 数组；立即读获准类别 |
| task_create | title 必需；subject/priority/deadline/skillNodes；追加 state.tasks，生成 id/completed:false/completedAt:null/createdAt |
| task_update | id；title/subject/priority/deadline/skillNodes；保持其他任务字段 |
| timetable_update_course | id；courseName/teacher/location/weekday/startPeriod/endPeriod/startTime/endTime/weeks/weekType/className/note；state.timetable.courses，复用 codec 验证 1–7 星期、1–20 节、1–52 周 |
| timetable_update_plan_block | planId/blockId；title/category/color/startTime/endTime/location/participants/note/teacher/className/weekdays/weekRule；state.timetable.plans[].cards，复用 createPlan，不改课程数组 |
| sleep_create | date/bedtime/wakeup/quality 必需；复用现有 sleep mutator 派生 durationHr，按起床日唯一 |
| sleep_update | id；date/bedtime/wakeup/quality；复用已有验证，不接受伪造 durationHr |
| sleep_delete | id；复用 deleteHealthRecord |
| exercise_create | date/type/duration/intensity 必需，note?；复用现有 exercise mutator，仅批准新增才 +2 SP 与历史 |
| exercise_update | id；date/type/duration/intensity/note；不重复加 SP |
| exercise_delete | id；不扣回已获得 SP |
| keydate_create | label/date 必需；追加 keyDates，不注入默认日期 |
| keydate_update | index；label/date；兼容既有无 id 的关键日期数组 |
| keydate_delete | index；删除定位行 |
| event_create | title/date 必需，priority?；追加 events，保留 completed/records 真实格式 |
| event_update | id；title/date/priority/completed；维护 completedAt，保留记录 |
| event_delete | id；删除事务 |
| plugin_install | id 为 knowledge-base/skill-tree/ai-advisor；安装并 enabled:true/visible:true，不加载远程代码 |
| report_annotate | range:{start,end}、annotations:[{blockId,comment,score}] 必需，score?；批量追加 approved annotations |
| reminder | text 必需；确认后追加 activity 的 approved reminder；通知由主执行者发送 |
| jobs_create | title/prompt/schedule 必需，enabled?；追加 aiAdvisor.jobs |
| jobs_update | id；title/prompt/schedule/enabled；保持 createdAt 和 lastRunAt |
| jobs_cancel | id；设置 status:'cancelled'、cancelledAt，保留 job 与批准历史 |
| trigger_config | enabled/intervalMinutes/frequency/timeWindow/events/conditions/capabilities/budget 的 patch；验证并更新 autonomy |
| knowledge_create_card | nodeId/front/back 必需，difficulty(1–5)/tags/source?；已安装启用 knowledge-base，追加 pluginData['knowledge-base'].cards |
| knowledge_update_card | id；nodeId/front/back/difficulty/tags/source；保留原复习计数、日程与 history |
| skill_update_note | nodeId/manualNotes 必需；已安装启用 skill-tree，更新已有 state.skillProgress[nodeId].manualNotes，不改时长/SP/解锁/历史 |

priority 为 low/medium/high，deadline 可为有效日期或 null；time 用 HH:MM。任务内容工具不切换 completed 或执行旧 HTML 内的任务奖励算法。计划块要求结束晚于开始，weekdays 为 1–7 非空数组，custom weeks 不超出计划 weekCount。运动 duration 为 1–600 整数。日期用真实日历验证，拒绝 2026-02-30。

报告块严格为 learning/goals/subjects/scores/health/tasks/logs/events。health 块要求 health 权限，events 块要求 events 权限，其余要求 learning 权限。混合批次中任一类别被拒绝则整批失败。score 是 0–100 数字，零分有效；重复 blockId 被拒绝。批注实际形状：

```js
{id, range:{start,end}, blockId, comment, score, createdAt, advisorName, status:'approved'}
```

可选顶层 score 在没有 scores 批注时追加一条 scores 块总体评分；已有 scores 批注时使用该块自身的 score。不会写 dayRecords，也不会覆盖旧批注；最新按块叠加由报告模块处理，完整历史保留。范围、相关报告源数据和批注集合是冲突基线；不会接受任意 HTML。

新知识卡片实际形状：

```js
{id,nodeId,front,back,difficulty,tags,source,createdAt: /* 毫秒 number */,
 nextDueDate: /* 批准时的本地 YYYY-MM-DD */,lastIntervalDays:0,
 consecutiveCorrect:0,reviewCount:0,history:[]}
```

知识卡片 nodeId 必须存在于 snapshot.nodes；更新不接受模型伪造的 reviewCount/history 等字段。知识库 before/after 和读上下文只投影 nodes/cards/resources 已知业务元数据；不把文件字节、任意 resource.content/base64/blob/bytes 或 data: URL 发给模型。HTTP(S) URL 不能带用户名/密码。输入 draft 中的资源文件字段保持原样，不删用户数据。外部 KB cards/nodes/resource 元数据刷新引起冲突时拒绝应用。

## 上下文、调度与 service 接线

readAdvisorContext 输出按获准类别的 `learning/timetable/health/events/plugins`。学习含任务、session、goals、dayRecords、sp、streak、spHistory；streak 仅含 count/lastActiveDate/protectedDates/repairedDates，spHistory 仅含 date/delta/reason/balance；缺失 SP 时为 null，不编造余额，不额外截断源历史。时间表/健康/事务记录投影已知字段；插件含 catalog、已安装启用的 pluginData 与 skillProgress。知识库只从 source.pluginData['knowledge-base'] 读，不自行访问 localStorage/IndexedDB；技能进度从 source.skillProgress 读。未安装或未启用插件的数据不出现，未知 pluginData 不发送。后台/native 的 source 投影需一并保留 sp/streak/spHistory。

notifications.enabled 默认 false；normalize 保留用户显式启用的值。领域不访问 Notification API，不请求系统 permission，也不自动改变开关。系统提醒必须由用户主动点击允许，由主 service 实际请求权限。

已知事件为 timer.ended/job.executed/session.completed/task.completed/event.completed/health.recorded/timetable.changed/data.changed/app.opened/report.opened。timer.ended、job.executed 是独立事件，不用 session.completed 替代。事件输出仅含 id/type/createdAt/at/taskId/jobId/timerId 元数据，不复制任意 payload。

frequency 为 interval/events/both。events 是最高事件监听频率，对订阅事件按稳定 id 去重，不套用 interval 冷却；无每日四次上限。interval 检查上次非 job trigger 的时间差。window 左闭右开，支持跨午夜。条件：

```js
{type:'daily-goal-below', thresholdPercent:40, before:'16:30'}
```

按当天 focus*/custom session.durationSec 与 goals.dailyHours 算学习时长目标比例；不计休息或昨天数据，达到 40% 或到 16:30 即不触发。条件按日期去重。预算默认为 null（无限制）；用户显式 maxRunsPerDay/maxTokensPerDay 才限制自主行动，tokens 来源 usage.daily[日期].totalTokens。

job.schedule 严格支持：

```js
{type:'once',at:'2026-10-08T08:00:00+09:00'} // 必须完整 timestamp+zone
{type:'daily',time:'08:00'}
{type:'weekly',time:'08:00',weekdays:[1,3]} // 1=周一、7=周日
```

job={id,title,prompt,schedule,status:'active'|'paused',createdAt,updatedAt,lastRunAt:null}；取消保留 status:'cancelled'。once 到时后可补执行一次；daily/weekly 仅在对应本地日期到时后产生一次。evaluate 不变更 job 或 activity。jobs 不受自主关闭、时段、频率、预算或自主能力空白影响。

trigger={id,prompt,kind:'job'|'event'|'condition'|'interval',jobId?,event?}。主执行者成功派发后必须记录 activity:{type:'trigger',triggerId:trigger.id,kind,createdAt,jobId?} 并对 job 更新 lastRunAt；跨调用/重载去重依靠持久化这些字段。seen 是可选额外已处理 ID 数组。now 默认 Date，使用设备本地日历；传带 Z 或明确 offset 的字符串就按该字符串的日历偏移运行，传 Date 使用设备本地偏移。

主执行者责任（本领域层不越界）：

1. chatservice 调用 config 白名单并禁止密钥入 state/聊天/日志/模型上下文；connection 布尔状态不等于真实 transport 连接状态。
2. 自主模型请求的工具列表应取 config.capabilities 与 config.autonomy.capabilities 交集；同时校验模型返回工具名仍在本轮允许集合内。领域批准复核全局 capability 与数据 permission。
3. enrich state 后再读取/提案；批准知识库时重新读取并检查外部 knowledgeBaseData_v1 快照，在事务中同步返回 draft.pluginData['knowledge-base'].cards。领域不写 localStorage、不写文件、不读取文件字节。
4. 所有卸载确认、断开凭据、取消后台工作、停止 UI/语音与安装运行 lifecycle 由 service 管理，保留历史。领域不提供任意卸载/执行代码工具。
5. 使用领域 evaluator 的后台应注入 evaluateAdvisorTriggers/readAdvisorContext；不要把 companion 自己的 fallback 的结果当作领域行为证据。实际系统运行、网络与通知需再检查连接/凭据和主线程批准。
6. 不承诺页面关闭后靠本领域模块执行、操作系统精确时刻、设备强制停止后继续运行或 IANA 时区/DST 的完整调度规则。

## 真实 TDD 与回归证据（2026-10-07）

环境：Windows，Node v22.23.2。普通 exec/apply_patch 因 ACL 失败；均按用户授权使用 elevated node 调 codex.exe --codex-run-as-apply-patch、UTF8base64 补丁，永久写集只有三条 owned_paths。没有 Git 操作、提交、发布、HTML 编辑或构建 bundle，没有派子代理。

主要真实命令（工作目录项目根，完整套件在 web）：

```powershell
node --test --test-reporter=spec web/tests/ai-advisor-domain.test.mjs
node --test --test-reporter=spec --test-name-pattern="category context rejects|event trigger metadata" web/tests/ai-advisor-domain.test.mjs
node --test --test-reporter=spec --test-name-pattern="secret field variants" web/tests/ai-advisor-domain.test.mjs
node --test --test-reporter=spec --test-name-pattern="notifications are|learning context includes" web/tests/ai-advisor-domain.test.mjs
node --test --test-reporter=spec --test-name-pattern="privacy " web/tests/ai-advisor-domain.test.mjs
# cwd: E:/Projects/知星MindStellar/web
npm.cmd test
# npm 脚本实际执行：node --test --test-concurrency=2 tests/*.test.mjs
```

为精简全回归输出，后续使用 node -e 包装 spawnSync('npm.cmd',['test'],{shell:true,...})；执行的仍是未更改的 npm test 脚本，捕获完整输出后显示全部失败细节、总计与退出码，没有写日志文件。

| 阶段 | 真实结果 |
| --- | --- |
| 初始 RED（尚无领域模块） | 28 tests，0 pass/28 fail，exit 1；AssertionError: missing domain behavior，不是 loader 崩溃 |
| 新集成 signature 对齐后 RED | 29 tests，0 pass/29 fail，exit 1 |
| 插件交互追加 RED | 33 tests，6 pass/27 fail，exit 1 |
| 全部工具/新设置实施中 | 35 tests，28 pass/7 fail，exit 1；缺 evaluator、style 与 timer/job 事件 |
| 首次 GREEN | 35/35，exit 0 |
| 自审危险 skillNodes/午夜日期 RED | 43 tests，41 pass/2 fail，exit 1 |
| 修复后的 GREEN | 43/43，exit 0 |
| 严格上下文/事件字段投影 RED | 2 tests，0 pass/2 fail，exit 1，PRIVATE_BYTES 泄漏断言复现 |
| 严格字段投影 GREEN | 45/45，exit 0 |
| 凭据别名 RED | 1 test，0 pass/1 fail，exit 1，CREDENTIAL_BYTES 泄漏断言复现 |
| 凭据别名修复 GREEN | 46/46，exit 0；真实纯函数、codec、health mutator，无业务实现 mock |
| 用户追加 notifications/SP/streak/history RED | owned domain 2 tests，0 pass/2 fail，exit 1；未调用其他测试文件 |
| notifications/SP 等追加后的 owned domain GREEN | 48/48，exit 0 |
| critical privacy 首轮 RED | 8 tests，0 pass/8 fail，exit 1；dayRecords 嵌套历史实际泄漏断言失败，其他 7 项为新 helper 缺失的行为断言，不是 loader 异常 |
| critical privacy 首轮 GREEN | 隐私 8/8，owned domain 56/56，exit 0；双侧运动/报告预览、SP delta、撤权、真实冲突检测与本地历史保留 |
| 26 个真实 mutation 投影覆盖 | 隐私 9/9，exit 0；追加覆盖测试初跑即 GREEN，无额外实现修改 |
| 本次最终 owned domain GREEN | 57/57，0 fail/0 cancelled/0 skipped，exit 0；本次未运行任何其他测试文件或全 web suite |
| web 首轮（其他模块同步开发中） | 259 tests，251 pass/8 fail，exit 1，201811ms |
| web 第二轮（其他模块同步开发中） | 272 tests，268 pass/4 fail，exit 1，224859ms |
| 指令变更前已启动的 web 第三轮 | 284 tests，280 pass/3 fail/1 cancelled，exit 1，172535ms；已停止全套件工作，不作为最新领域版本验收 |

首轮八项写集外失败：ai-advisor-settings.test.mjs 模块加载 Unexpected end of input；窗口 bottom dock stays at bottom when minimized、model recording without configured consent、proposal editor draft and focus survive a render、async stop rejection is observed；companion closed-page scheduled chat 与 disable/disconnect/uninstall/server stop（HTTP 404）；报告 keyboard tab navigation/dialog fit 的居中断言。未修改任何这些他人文件。

第二轮四项写集外失败：settings 的 provider requests whitelist configuration、settings save style and permissions；companion 的 disable/disconnect/uninstall/server stop、autonomy never runs before interval/outside window/over budgets。已只读核对后者走 companion fallback 而非领域 evaluator，并回传给主集成。

第三轮历史输出涉及 companion 的 closed-page scheduled chat、disable/disconnect/uninstall/server stop 超时、permission revocation/deduplication、normal snapshot sync/foreground chat（499≠200）；当时其他工作者正在改集成，按用户最新范围限制不排查、不修复、不重跑他人测试。本次最终验收仅为 owned domain 57/57；全项目结果由主执行者集中确认。

## 自审结论与限制

遵守用户禁止子代理要求，由作者单独按 review checklist 自审，弱于独立评审。本次使用 TDD、系统性排查与完成前验证技能：先确认本地快照/模型输出的真实边界和原应用数据格式，运行隐私 RED，再增加独立纯投影并验证 GREEN。既有源数据与未授权业务对象未被删改，批准/取消历史保留。自由文本内主动粘贴的秘密或跨类别内容不能只靠字段名识别；主 service 仍须管控模型输入与会话权限继承。外部 localStorage 事务、真正发送提醒、网络请求、任务完成 SP 奖励、HTML/布局/构建/原生调度均不在此写集实现；不把这些限制或其他模块未完成的测试称作已通过。
