# 技能树验收记录（2026-10-23）

## 本次反馈 1–2：网页版验收入口

1. **技能树未正常显示：** 已修复组件缺失或初始化失败后一直留下旧“0/0”空壳的问题，加入加载状态、重试和恢复指引。正常 HTML／本地网址均实测显示 92 个节点并在重载后保留。用户原截图的具体触发原因尚未确认，详见文末“空白渲染反馈复核”。
2. **可进入的验收入口：** 双击 [打开知星网页版.cmd](../web/打开知星网页版.cmd)，或在仓库根目录执行 `npm run start --prefix web`，再打开 [知星网页版](http://127.0.0.1:18765/)。点击左上角设置图标 → 插件 → 技能树卡片的“打开”图标。未安装时先点击“安装”；已停用时在“技能树设置”启用后打开。已有数据继续使用原浏览器及原入口；可通过“模板”添加能力；没有技能树时可新建或从模板创建。

本次按用户要求仅处理 HTML／本地网址，未更新桌面启动器。仓库根的 `知星MindStellar-v2-streak.html` 和桌面现有成品不用于本次验收。若从 `file://` 切换至本地网址，须先在原页面导出、再到新入口导入；两个入口不会自动共享学习记录。

状态：技能树最终审查 I1–I5、M1–M3 均已关闭，最后的连续存储失败恢复提示也已通过限定复核。移动知识页打包依赖已补齐并通过离线启动/保存/重载/打开验证。功能审查通过不代表全量验收通过：J/Q34 仍保留历史完整回归失败与未验证的真机场景。

前次状态：Tasks1–5 已通过各自独立审查；Task6 状态 DONE_WITH_CONCERNS，最终完整回归与定向修复已结束，整体交付尚待独立审查。本文以设计 A–J/Q1–Q36 逐项对应可查证据；独立整体审查由主任务在本轮报告冻结后执行。用户再次提供的 AGENTS 要求已纳入：逐条闭环、实际操作和渲染、保留失败与未完成项，不用源码字符串代替验收。

证据目录：`.superpowers/sdd/2026-10-23-skill-tree-implementation/`。本轮详细命令、退出码、日志、文件和限制见 `task-6-report.md`。先前 Task2/3 清理失败仍为失败记录；本轮最终套件结果以文末为准，不把旧局部通过提升为全套通过。

## A–J 对应

| 组 | 实现结果、实际行为与证据 | 本轮结论 |
|---|---|---|
| A 图与编辑 | I5：锁定节点关联资料支持点击/Enter打开，停用插件不提供打开入口； `skill-tree-ui-browser.test.mjs` 实际宿主 commit/reload 后图、拖动坐标、连线环路拒绝、手动布局、领域/路线、树归档/新建/恢复和冲突草稿恢复；92节点可经picker全部定位；`skill-tree-domain.test.mjs`“review7”更正旧来源不覆盖最近学习。截图 `skill-tree-legacy-overview.png`、`skill-tree-legacy-detail.png`、`skill-tree-mobile-editor.png`、`skill-tree-conflict-review.png`。 | 已实现并有实际浏览器证据；当前最终全套内相关技能测试通过，J整体仍有失败。 |
| B 学习成长 | `skill-tree-host-browser.test.mjs` 实际节点直接学习、无任务/任务路径、暂停保护、首启时间/阶段捕获、日志失败保留重试、原生mock失败回滚、补录40/20→30/30、失效阶段待处理和两步改派、旧日志仅改文字不造分钟、关联名称报告投影、重开一次记录；UI测试60分钟默认平分并手改。`skill-tree-acceptance-browser.test.mjs`实际注册宿主触屏补录60分钟、SP1与reload保持。 | 已实现，实际日志/计时交互已覆盖；当前全套内技能测试通过；整体限制见J。 |
| C SP与奖励 | domain“SP conversion cap and next phase preserve history”“SP cannot borrow reward, lowered cap preserves earlier rate”检验1SP18分钟/30%/倍率仅影响后续/不足拒绝；service“SP persistence failure rolls back wallet, claims, histories and notifications; retry once”检验原子保存与重试；UI目标600→60须确认并立即结算20SP；实际宿主SP1扣99、真实补录条数仍1。50%5SP、100%15SP的阶段claim去重及下调再达标由domain/service验证。 | 金额和时间规则有纯领域、提交与真实UI证据；当前全套内技能测试通过；整体限制见J。 |
| D 前置与阶段 | I3：每阶段折叠历史展示真实/SP/校准、来源日期及50/100%领奖；M1空说明与数值目标区分； domain多前置、100%默认、自定门槛、豁免、共享路线、归档不放行、下调保留既得资格、新阶段0且历史可用；advisor实际受控模型锁定校准例外不开放自身普通学习；growth actor约束拒绝AI激活；UI下一阶段明确用户操作。 | 已实现；当前全套内技能测试通过；整体限制见J。 |
| E 顾问校准 | I2：审批绑定当前第二阶段，共享手动目标影响计算，展示奖励差额/SP余额容量/新增资格与保留资格； `skill-tree-advisor.test.mjs`受控传输提交→提案→确认/取消、真实等待中学习/目标变更拒绝、撤权/耐久边界拒绝、并发确认取消不重用、锁定节点100%但allocations0/SP20；实际浏览器卡片确认和composer冻结证据；Task5Fix1补充stop/close/dispose/config/conversation异步证据准备取消及晚期summary/title撤权。 | Tasks4/5修复已独立复审通过；本轮最终全套确认当前代码。 |
| F 自主权限 | I1：原send/poll取消guard贯穿每个批次操作和持久化等待，独立用户批准语义保持； advisor四类对象CRUD独立权限、原ID恢复、后台授权结构一次执行、取消job拒绝、有积累target需确认；`skill-tree-advisor-browser`两处权限设置同步；`ai-advisor-background`现有手动/定时/事件调度及milestone稳定去重；mobile真实Java AdvisorPolicy/Protocol白名单/禁止成长写入。 | 复用现有调度；Java测试与APK构建不替代真机调度，见限制。 |
| G 模板与知识库 | I4：失败文案引导选择已保留资料，web先持久化再放置，实际reload恢复原doc；native同文件恢复不再次写文件； 无AI内置/个人模板UI实例化；domain模板清除个人历史/引用、新ID不按同名合并、layout保留；knowledge adapter默认空不扫库、选已有stableID、真实workspace新建/目录选择、重名拒绝、placement失败同文档重试、cancel；重命名/删除标失效、unlink不删文档、quote旧快照/whole doc当前修订冻结；真实composer发送与close取消由Task5测试；native创建后persist/refresh/render失败实际协调器mock同ID物理保存一次。 | 没有延后KB/AI功能；浏览器IndexedDB及native mock有边界，真机文件系统未验证。 |
| H 迁移与恢复 | domain实际旧92节点/9领域/备注/余额37/旧倍率/50%资格/历史保护、幂等不补奖、损坏关系显式修复；`skill-tree-backup.test.mjs`真实非空service生成完整state经readImportBackup和state-codec往返（包含SP/confirmed evidence/claims/grants/templates/phase/pending）；恶意格式恢复前零写；`data-management.test.mjs`实际恢复保护入口。 | 已实现完整备份与codec验证；当前全套内技能测试通过；整体限制见J。 |
| I 真实界面 | 最终修复新增390大字号历史展开与审批影响截图、真实点击/Enter打开/禁用、失败重载验证；M2四测试截图改import.meta.url； 最终真实注册宿主六图 `skill-tree-final-{desktop-light,desktop-dark,mobile-light,mobile-dark,desktop-large,mobile-large}.png` 与matrix.json；1280/390、背景浅246/243/236→深33/42/36、18.2→27.3px、无横溢/详情左右裁切；键盘Enter/返回焦点，触屏补录并保存；computed reduced-motion none/0s/auto。图概览/drag/connect/editor/92节点另见A图及ui-browser真实行为，非以详情截图替代图验收。 | 本轮matrix1/1通过；已实际查看桌面深色与390大字号，root另看浅/深/窄/大字号。 |
| J 回归 | 全web npm test与全mobile npm test；插件安装/停用/卸载、任务日志报告名称、权限与KB保存、数据备份原有套件。当前源码web build→134目的文件哈希守卫sync→cap:sync→offline Gradle成功；web/mobile/public/www/Android assets/APK zip内runtime SHA完全相同。 | 完整web1056/1088通过、32失败exit1；mobile97/97 exit0；32定向复验通过。J未通过，详见文末。 |

## Q1–Q36 逐项闭环

下表编号沿用用户原编号；每行对应上面的具体测试、场景和截图，不将“文字存在”作为证据。

| 编号 | 决定与实现 | 对应证据 |
|---|---|---|
| Q1 | 能力成长主、路线辅助、SP激励 | A/B/C，实际详情、路线共享、SP与日志分离 |
| Q2 | 能力节点，知识作为支撑 | A/G，节点目标及可选资料 |
| Q3 | 投入为主，可选顾问检验 | B/E，无AI学习、confirmed校准 |
| Q4 | 手动/无AI模板/Agent协助/授权自主 | A/F/G，图编辑、模板、受控CRUD |
| Q5 | 校准必须用户确认 | E，pending不改进度/确认后生效；I2第二阶段审批/完整影响 |
| Q6 | 专注自动与补录 | B，实际timer/log、触屏60分钟补录 |
| Q7 | SP成长 | C，实际SP1且不制造时长 |
| Q8 | 无AI模板搭建 | G，内置与个人模板实例化 |
| Q9 | 整树自主范围 | F，四类CRUD权限与树生命周期；I1原批次取消guard |
| Q10 | 四类CRUD、两设置页同源 | F，独立权限单测及两页browser同步 |
| Q11 | 领域/具体能力 | A，领域创建/移动/面板保存 |
| Q12 | 当前阶段100% | B/D，完成后保持/新阶段0 |
| Q13 | 严格前置与豁免 | D，多前置门槛与waive |
| Q14 | 默认100%且可改 | D，domain/node form保存 |
| Q15 | 默认/建议目标可改 | A/B/G，template目标与target确认；I2奖励/SP容量/资格完整确认 |
| Q16 | 事件/定时/手动统一调度 | F，background与milestone dedup；真机外部限制见下 |
| Q17 | 18分钟/30%可调 | C，domain/service与UI真实SP |
| Q18 | 多能力平分可调、总时长守恒 | B，UI60默认平分、40/20、host30/30 |
| Q19 | 用户明确下一阶段 | D/F，actor约束/明确按钮；I3旧阶段投入与领奖可展开 |
| Q20 | 路线共享同能力进度 | B/D，route引用同ID不复制 |
| Q21 | 默认无KB、显式选择 | G，空references不加载/选/创建；I4明确选择已保留资料恢复 |
| Q22 | 内置+个人模板、无模板交换 | G/H，静态提取/实例化；整体备份保留 |
| Q23 | 前置属于节点 | D，路线引用不叠门槛 |
| Q24 | 下调保留入口并补足提示 | D/E，calibration下降既有grant不撤 |
| Q25 | 50%5/100%15各一次 | C，claim去重/目标确认20SP/retry |
| Q26 | 图定位进度/路径反馈 | A/I，current定位与主题图截图 |
| Q27 | 选已有或新建关联 | G，实际dialog、失败重试/同ID；I4创建/关联失败重载恢复且不重复文件 |
| Q28 | 旧固定树变个人树保留积累 | H，真实旧定义92节点迁移 |
| Q29 | 最近实际学习定位 | A/B，viewState与更正旧源不覆盖 |
| Q30 | 节点直接专注不强制任务 | B，真实无任务startLearning与timer guard |
| Q31 | 新阶段新增目标0、旧成果资格保留 | D，next phase/history/grant；I3历史真实/SP/校准/claim来源日期 |
| Q32 | 全图可访问、锁定明确、路径突出 | A/I，92picker/locked computed/图概览；I5锁定资料可点击/键盘打开 |
| Q33 | 独立编辑模式、拖/连/表单 | A/I，pointer与键盘替代/环路反馈 |
| Q34 | 首版完整 | A–J，当前完整回归有失败、待整体独立审查，未宣称完成 |
| Q35 | 锁定可确认校准、普通成长仍受限 | D/E，allocations0/SP20且canLearn false |
| Q36 | 整体理解书面设计 | `docs/superpowers/specs/2026-10-23-skill-tree-design.md`，A–J/Q追踪本文 |

Q37授权自主实施；本轮无提交、推送、合并、安装设备、用户目录清理。

## 本轮命令与失败记录

完整原始日志保存在Task6报告目录：

- helper原始完整RED12/15 exit1（93390ms）→第一次修复15/15 exit0→全suite暴露Node退出回调问题→新增延迟回调RED0/1→完整16/16 exit0（102863ms）。`task-6-helper-{red,green,delayed-red,final}.txt`。
- matrix初始因媒体处理重写测试字号设置而失败，按媒体后设置字号修正测试后1/1 exit0（28261ms），不修改产品字号。`task-6-focused.txt`/`task-6-matrix.txt`。
- 移动同步原测试期待已移除inline函数。实际点击揭示standalone无返回入口（保留RED），最小HTML修复后独立点击返回与iframe隐藏3/3 exit0（38796ms）。`task-6-mobile-navigation.txt`。
- 首轮完整mobile93/97 exit1（287185ms），4项浏览器cleanup失败，非全绿。两项Windows shell执行失败与两项延迟Node退出须分别诊断。首轮web业务Office/PDF断言后cleanup失败阻止server.close而挂住，Ctrl-C中断exit1无完整TAP汇总。第二轮web另见Windows shell失败，保留日志，最终复验结果待补。
- `npm --prefix web run build`、守卫`task-6-source-sync.ps1`、`npm --prefix mobile run cap:sync`、私有JDK21/SDK+`gradlew.bat -p mobile/android --offline assembleDebug`均exit0；Gradle18秒217tasks。runtime含APK ZIP内SHA `29732777e4a4fccc97c48d18588bd9d8cf0f738e17dba741cc1ed59fd6099c1d`，知识页面返回修复同样进入APK。证据`task-6-artifact-hashes.json`。

## 真实边界与待完成

- 所有浏览器使用helper新建临时profile、隔离IndexedDB，server knowledgeFilesystem:false、受控模型及mock vault。native路径仅内存mock，未连接真实SQLite、个人资料或付费模型。
- Java策略/协议、codec及APK资源/构建不等于真机文件创建、系统后台调度或真实触屏接受；没有安装设备授权，本轮未执行设备安装。触屏证据为Chrome CDP实际触摸事件。
- 当前完整web/mobile均取得真实退出；未解决为完整web失败中六项已复现本功能前问题的行为断言、两项配色契约及Windows shell启动/清理限制，另待独立Task6与整体审查。完成前不将Q34/A–J整体标为交付通过。

## I 补充：大字号图节点遮挡修复

Root实际截图审查发现两个未编辑旧节点在150%字号重叠37.1875px；已用DOM bounds确认并取得RED（task-6-layout-bounds.json / layout-safety-red.txt）。仅graph/styles渲染层改为14px基准整张plane几何等比例放大，保留持久坐标；连线、定位、fit和拖动逆变换一起处理。最终实际graph单独1/1 exit0（task-6-layout-green.txt，29897.6457ms），覆盖旧节点不重叠、315px卡宽、边端点、fit、touch、30px→20单位、重开、字号恢复210px。已看skill-tree-final-large-graph-fixed.png，Minecraft/练字之间空隙可见；root也已查看。

六场景matrix后来改用真实外观设置保存21px，避免临时CSS被界面刷新还原。它在task-6-layout-matrix-diagnostic.txt中的子测试通过25.80s，但该命令总计1pass1fail/exit1（另一个graph当时仍错误假设fit后zoom1），不能称matrix命令exit0。graph随后独立通过完成该问题闭环。最终完整套件已包含两者，均通过。

helper新增未知Windows snapshot失败时禁止fallback kill、保留profile的实际close回归，已通过；历史聚焦17个helper用例中16通过、初始化用例触发原60秒总测试时限；最终完整web内17/17通过，未扩大单条15秒shell预算或通过重试掩盖。原默认并发2的shell失败未知原因仍列环境限制，最终串行结果不冒充默认npm test结果。


## 最终实测结论（DONE_WITH_CONCERNS）

- `web`目录执行`node --test --test-concurrency=1 tests/*.test.mjs`：**1056/1088通过、32失败、0取消/跳过，exit1，3125572.4492ms**。完整日志task-6-web-complete.txt。默认npm test是并发2；不得把本轮串行结果说成默认全绿。
- 随后`mobile`目录`npm test`：**97/97通过、0失败/取消/跳过，exit0，187269.4376ms**。task-6-mobile-complete.txt。无仍运行套件。
- 全web中14个skill-tree文件**96条实际TAP全部通过**、无skip/cancel；helper生命周期**17/17通过**。task-6-skill-test-index.json。它们是失败全套的子集，不能替代J。
- 完整套件结束后，仅按root授权修正17个既有测试夹具：8截图cwd、2静态服务root cwd、5reminder cwd、settings缺失主题变量、voice缺4静态依赖；helper仅为传入截图目标建父目录，未改cleanup语义。顺序定向**21/21、3/3、6/6、2/2**均exit0、0skip/cancel，业务断言保持，截图之后的PDF/保存/重开断言实际执行。全部命令与原始日志见task-6-report.md。
- 原32失败逐项索引task-6-full-failure-index.json：22夹具阻断已定向复验；2Windows shell（启动15273ms SIGTERM未执行业务，清理15306ms SIGTERM，后者hit-test已定向通过）；2本功能前配色契约不一致；6行为断言仍失败（后续定向对照已确定为既有问题）：课表Excel后备份预览、2PDF选文件、完整备份恢复入口、旧v1提醒备份兼容、报告PNG剪贴板。没有把源相同当通过；初次冻结尚未取证；后续实际对照已记录同一input/clear调用栈并排除该观察中的技能初始化重绘原因，见文末。精确触发/断言/基线及待验证点见报告。
- 配色原始证据：integration-base样式完整SHA22e47704…与当前一致，报告受影响CSS与task-3-base逐字同SHA4d2aaf61…；既有色彩实现和断言均未修改。尚无依据将其归为技能树引起，但仍保留失败。
- 最新布局源码重新web build→134哈希守卫source sync→cap sync→offline Gradle均exit0（Gradle35秒217tasks）。首次因缺失旧Task6输出manifest在复制前失败，保留记录；仅131旧值+3经当前生成源逐字证明的值恢复守卫，新manifest真实存在且134条全部实核。旧pre-layout29732777…仅历史；**最终runtime五处含APK ZIP为11cff8c1e51d2d1bd896b94eca1fdb7fc9ef79fd4ac3794e42ebd1cb30a92aa0**，KBHTML五处8c6415c3…，task-6-final-artifact-hashes.json。codec与Task6 postTask5基线SHA相同；main/bridge不在生成目标且未编辑，但无前后SHA快照，不冒称已哈希证不变。

A–I当前功能证据已逐项建立；J整体回归与Q34完整交付**尚不能标全通过**。独立审查与六项已归因既有行为失败的后续处理由主任务决定。无功能延期、无真机安装、无真实用户数据或外部模型测试；真机文件/后台/触屏仅列外部验证边界。


## 六项失败归因补充（实际对照，未修既有产品）

主任务要求在独立审查前处理归因疑虑。仅新增隔离诊断工件并更新文档，没有修改已冻结源/测试、重复full或重建APK。`task-6-six-diagnostic.mjs` exit0；`task-6-before-feature-diagnostic.mjs`首轮诊断静态路径错误exit1，修正新工件后exit0；原日志均保留。详细行为/边界/最小修复建议见task-6-report.md末节。

- **647/648/650/651上传/恢复**：四场景×原setup/等待skill.ready共8次，change时File name/size正确，事件后同一个`isConnected`输入files为空。当前effective module无DOM替换；appearance-settings.mjs38的全局change finally无差别清空所有file输入。保存preTask3整页+完整runtime（无新skill runtime）也实际复现，setter栈old194330/current195317。仅在内存移除该监听器，两版本同PDF保留24195bytes并真实解析出PDF测试课程。明确既有上传缺陷；未修产品，原四失败仍保留，不能称恢复后的断言已通过。
- **657旧备份**：相同未修改的2026-08-01备份分别经current/保存integration-base importer，均拒绝“备份提醒：重要日子格式无效”。输入有两个空日期keyDates，reminder校验先于skill校验。旧importer使用相同共享当前reminder依赖（本功能未改；无单独历史依赖快照），边界已注明。明确既有兼容风险，未改变校验或用户备份。
- **1060报告剪贴板**：当前和保存preTask3整页+完整runtime实际await导出分别1594/1478ms，均捕获html2canvas `Attempting to parse an unsupported color function "color"`。发生在Canvas创建前，未生成Blob、未调clipboard，toast明确失败；不是断言过早。明确既有CSS颜色导出缺陷，未修主题/renderer。

六项归因现在已明确，但六条原始断言仍失败、用户影响未消除；状态继续 **DONE_WITH_CONCERNS**。不将既有问题冒称通过，也不扩展技能树任务去修改课表/提醒/剪贴板产品。96技能、97mobile、32定向通过与最终APK证据保持有效；完整web仍1056/1088、exit1，等待独立审查。

## 最终评审修复验证（本轮）

完整明细与所有失败尝试见 `.superpowers/sdd/2026-10-23-skill-tree-implementation/final-fix-report.md`。

- 最终纯领域/service/advisor/KB与本轮缺陷回归 **78/78，exit 0**；`final-fix-focused-final.txt`。
- 本轮实际浏览器及原有Advisor/KB回归 **8/8，exit 0**；`final-fix-browser-regression.txt`。随后针对展开截图的聚焦场景 **4/4，exit 0**；`final-fix-visual.txt`。
- 新原生协调器重建案例3/3（包含在上述78中）：首个catalog持久化失败后，以现有目录刷新找回同一物理文件，catalog随机ID可重建；persist成功后refresh/render失败保留原ID。三类均只有一次file/save；不是用户设备证明。
- 浏览器quota持续失败无法凭空持久化：明确保持当前页，恢复存储后对同文档重试；不声称已持久保留。placement失败先保存文档，重载后可选回原ID；关联失败也可重载后选择原ID。
- 权威新截图：`web/test-results/skill-tree-final-fix-history-readable.png`、`skill-tree-final-fix-approval-styled.png`、`skill-tree-final-fix-open.png`。原history顶部截图保留但不能代表展开历史布局。旧Task6 root focused图与 `web/web/test-results` full-run图保留，日期/运行来源仍按Task6报告区分，未清理旧图。
- **完整web仍1056/1088，32失败，exit 1**。32条旧定向通过仅解决22个原始失败；剩余10个（2 Windows、2旧style、6旧产品行为）仍未修复。旧mobile97/97、skill96与Task6构建均早于本次修复；不作为当前全套GREEN。J/Q34仍未通过完整回归。
- 未安装设备、未做真实原生后台/触屏/文件系统验收；未提交、推送、合并或清理。最终批准待根代理限定范围复审。

最终打包补充：正式sync补齐知识页的模块/样式/本地资源，431目的地守卫清单、306依赖逐字节跨public/www/Android/APK一致。最终web build、cap sync、offline Gradle（26秒）均exit0；最终APK与完整SHA见final-fix-artifact-hashes.json。离线实际打包知识页启动/保存/reload/open及本地DOCX解析2/2 exit0（final-fix-packaging-verified.txt）；最终真实宿主截图4/4 exit0（final-fix-final-screens.txt）。旧独立顾问Office附件/文件生成的raw ESM裸依赖分支仍在限制内，未宣称所有动态附件路径通过。原native codec未改。

## I4 唯一残余纠正（限定复审后）

`final-re-review.md` 确认 I1/I2/I3/I5/M1–M3 已处理，I4 尚有连续配额失败时错误宣称资料已保留。经根代理明确限定授权，本次仅保留adapter pending的未保存标志，每次ensure失败继续提示保持当前页；ensure真正成功后才清标志，随后关联失败正确提示选择已有资料。完整报告见 `.superpowers/sdd/2026-10-23-skill-tree-implementation/final-residual-report.md`。

RED：新增单位场景0/2、实际quota浏览器0/1；GREEN：相关单位回归16/16、仅quota匹配浏览器1/1，均exit0。实际验证创建一次、连续两次ensure失败、存储恢复后关联失败、最终同ID成功。未重跑其他已通过场景/全套/截图。

本次一次webbuild→431旧目标守卫sync→cap→cachedofflineGradle全部exit0，Gradle7秒；新 `final-residual-mobile-generated.json`、`final-residual-artifact-hashes.json` 验证当前431目标与306资源跨源/public/www/Android/APK字节一致。APK与运行时新SHA见报告；旧manifest/修复/审查报告全部保留。J/Q34既有完整回归失败与非真机限制不变。

## 最终交付状态

最终独立结论见 `.superpowers/sdd/2026-10-23-skill-tree-implementation/final-residual-review.md`：I4 连续 quota 失败残余 ADDRESSED，无新问题；结合 `final-re-review.md`，I1–I5 与 M1–M3 全部关闭。最后精确纠正的相关单元16/16、浏览器1/1，构建/同步/Capacitor/离线Gradle与哈希校验全部exit0。根代理再次核对431目的地及306资源在源/public/www/Android/APK中的字节一致；未重新运行无关全套。

当前APK：`mobile/android/app/build/outputs/apk/debug/app-debug.apk`，42,924,767字节，SHA256 `eb3edcf6371934071881f8519d120a72b5e6c2a0e34863ec052cb30f1d8b32e9`。此前APK哈希均为历史产物。相关最新证据为 `final-residual-report.md`、`final-residual-artifact-hashes.json`、`final-residual-exits.json`。

J/Q34未通过完整回归：原始1056/1088、32失败保留，22个原始失败由定向修正闭环，仍有10个既有问题/环境限制。设备后台、实际触屏/文件系统及旧独立顾问Office动态依赖限制不变。没有提交、推送、合并、安装或清理；工作区与证据保留。

## 空白渲染反馈复核（2026-10-23）

| 用户编号 | 处理结果 | 新鲜验证证据 |
|---|---|---|
| 1 | 移除旧统计零值和空画布占位。正常加载显示载入状态并自动转入技能图；组件未加载时提供“重新加载”；初始化失败时显示“重试”及数据管理恢复指引。重试不清空或重置技能树、SP、任务、学习记录、课表等业务数据。 | `skill-tree-startup-browser.test.mjs` 的 HTML／HTTP 正常 UI 安装、打开、重载；延迟初始化自动恢复；阻断脚本后解除并重新加载；无效技能数据连续重试保留原值。桌面、390px 浅色／深色实际截图。 |
| 2 | 现有 Web 启动器与本地网址作为验收入口，README 和本文顶部列明点击路径、安装／停用分支，以及旧 HTML／桌面成品与数据原点差异。 | `entry-probe.mjs` 对实际运行的 `http://127.0.0.1:18765/` 使用隔离浏览器，从设置→插件安装并打开，载入 92 个节点；刷新重开仍为 92，旧壳不存在、零页面异常、390px 无横向溢出。 |

本轮命令：

```powershell
npm run build:workspace --prefix web
node --test web/tests/skill-tree-startup-browser.test.mjs web/tests/skill-tree-host-browser.test.mjs
node .superpowers/blank-skill-tree-2026-10-23/entry-probe.mjs
```

构建成功；浏览器定向回归 **11/11 通过、0 失败、退出码 0**；正式本地入口探针退出码 0。新测试先复现旧空壳失败后验证修复。源码与生成 bundle 的限定差异已检查，独立只读复核未发现新增阻断问题。

证据：[测试日志](../.superpowers/blank-skill-tree-2026-10-23/startup-green.log)、[修复前失败](../.superpowers/blank-skill-tree-2026-10-23/startup-red.log)、[正式入口结果](../.superpowers/blank-skill-tree-2026-10-23/entry-probe-result.json)、[桌面技能图](../.superpowers/blank-skill-tree-2026-10-23/entry-desktop.png)、[窄屏技能图](../.superpowers/blank-skill-tree-2026-10-23/entry-narrow.png)、[窄屏深色错误恢复](../.superpowers/blank-skill-tree-2026-10-23/failure-narrow-dark.png)。

边界：未读取用户个人浏览器配置，不能确认原截图究竟由哪个入口、数据或脚本加载失败触发；已确认并修复相同空壳症状的异常处理缺口。未单独覆盖首次迁移写入失败后恢复存储并重试成功；未重跑历史全量套件，本轮通过不改变前文 J/Q34 的历史结论。本轮未更新桌面启动器、桌面成品或 APK，也未提交或推送。