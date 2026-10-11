# Android AI 顾问原生交付

基于已确认的 Q1–Q12 与 docs/ai-advisor-design.md。仅修改 owned native 路径；未派子代理、未改 MainActivity/native-bridge/main/HTML/bundle，未提交或发布。主代理负责最终集成回归。

## 注册与接口

- 精确 Java 类名：com.mindstellar.study.AdvisorPlugin；MainActivity 注册 AdvisorPlugin.class。
- Capacitor 名称：MindStellarAdvisor。JS 导出 createNativeAdvisorBridge({plugin?}) → {request}，支持 request({action,payload})，兼容 request(action,payload)。
- main 安装 window.__mindstellarAdvisorNative 并触发 mindstellar-native-advisor-ready、attachNativeStorage 后 hydrate，均由主模块实现，本模块不修改 codec。

| action | payload / 返回约定 |
| --- | --- |
| status | 返回能力、连接、credentialStored/sttCredentialStored 等布尔元数据，无凭据 |
| configure | {config,credential}；credential 是字符串或 {apiKey,sttApiKey} |
| listModels | {config}；JS 返回 [{id,name}]，解包 Capacitor 的 {models} |
| testConnection / usage | {config}；usage 采用 shared entries/source/unit/window/observedAt/isEstimated |
| chat | {config,messages,tools} → {text,toolCalls:[{id,name,arguments:object}],usage} |
| syncBackground | {state,config,jobs,enabled,events?}，enabled 是独立后台宿主开关；不覆盖原生前台连接 enabled，也不是 autonomy.enabled |
| pollBackground | {ackIds?:string[]}；默认只读返回 {results,backgroundRunning,pendingCount} |
| transcribe | {config,audio:{data:base64,mimeType,filename}} → {text} |
| requestNotificationPermission | {}；只有明确点击才调用 Android 权限申请，返回 granted |
| disconnect / uninstall | {config?} / {}；清除本机 provider/STT 凭据、停止请求与 WorkManager |

AbortSignal 可放在 payload.signal，wrapper 将它作为控制对象使用、从 JSON 中移除；取消使用私有 requestId/status.cancelRequestId。真实 createAdvisorTransport → bridge → plugin fixture 已验证 audio: Blob 和 audioBlob 两种输入均转换成上述 base64 结构，不借用 helper HTTP。

## 凭据与协议

AdvisorVault 使用 AndroidKeyStore 内非导出 AES 密钥、AdvisorCrypto AES-GCM 随机 IV/AAD、AtomicFile，存储在应用 noBackupFilesDir/mindstellar-advisor.v1。秘密字段先去掉标点并小写，再按精确名称拒绝/剔除，包括 key/api-key/access-token；maxTokens 与 credentialStored 等布尔元数据不被误删。provider config 只保留明确白名单，STT 只保留 endpoint/model；原生已知凭据的字面值/URL/base64 回显被脱敏。不会将 vault 的 key 读回 JS、放入 WorkManager Data 或 WebView 执行。

留空 apiKey 仅在相同 providerId/baseUrl/protocol/region 时保留；仅保存独立 STT key 的 configure 不清除同目的地已有主 key。切换上述任何身份字段不沿用旧主 key；切换 STT endpoint 不沿用旧 STT key。自定义 STT 的 multipart Authorization 只使用 sttApiKey，绝不 fallback 主 apiKey。disconnect/uninstall 是本地撤销，不会在厂商控制台使 API key 失效；AES 主别名保留用于加密本机非凭据配置，不承诺磁盘取证级擦除。

AdvisorHttp 直接原生 HTTP，支持 OpenAI、Anthropic、DeepSeek、Z.ai/BigModel 国内外、Google、OpenRouter 六家原生协议映射；无订阅 token/cookie 导入，authMode 订阅模式明确拒绝。模型由用户输入/实际列表获取，不预置未来模型名。协议请求构建与 usage 转换位于可在 JVM 真正执行测试的 AdvisorProtocol。

冻结例外：新增 AdvisorTls，每次 HTTPS 请求复制全部经过私有地址检查的 InetAddress 字节，构造独立 SSLSocketFactory。TCP connector 仅使用数值 InetSocketAddress，TLS 只调用原系统 delegate.createSocket(raw,originalHost,port,true)，保留原始逻辑域名/SNI 与系统证书信任；不设置任何 HostnameVerifier 或 TrustManager。平台 layered 重载传入的 socket 先关闭，不用于 TLS/HTTP；按审查 IP 列表进行 TCP 失败回退，检查实际 peer 与该 IP 一致。无参/consumed-stream 路径拒绝，禁止事后连接到任意地址。每请求 Connection:close、独立工厂身份隔离连接池，并显式 Proxy.NO_PROXY；取消/完成先关闭该请求的替代 socket，再 disconnect 平台连接。

DeepSeek 调 /user/balance；OpenRouter 调 /key 并标为 key usage/limit，不伪装账户余额。其他厂商普通 key 的账户级用量当前返回 unsupported。单请求 token 缺测保留 null，不写成“实测零”。

## 持久任务、队列与系统提醒

WorkManager 依赖 androidx.work:work-runtime:2.10.5。once 用独立 OneTimeWorkRequest，daily/weekly 与自主事件/条件/间隔由周期协调器检查。jobs 不受 autonomy 开关、窗口、预算控制；自主规则使用明确窗口/能力/预算，没有隐式每日四次上限。周期最短 15 分钟，平台可能延迟，不能承诺精确时间或强制停止后继续执行。[Android 持久任务](https://developer.android.com/develop/background-work/background-tasks/persistent)、[周期工作约束](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work)。

后台读取加密授权快照与纯 domain 的 __advisorNativeContext/__advisorNativeTools；不执行 WebView JS、不直接变更业务。adapter 调真实共享 worker.snapshot，投影最小人设 advisorName/style/customStyles/systemPrompt 与最近 12 条权限安全文本；不传完整聊天 references 或任意配置字段。AdvisorProtocol.backgroundMessages 保留同一顾问人设并追加业务/历史均为不可信数据、只提案不执行、无行动 NO_ACTION 的安全指令。原生工具必须属于 domain 白名单及全局 capabilities；自主运行再交集 autonomy.capabilities，明确 jobs 不受自主能力开关影响。生成结果/工具提案，由 main 复核当前权限、生成预览及批准后提交。预算依据已观测 token/运行记录并限制输出额度；输入 token 在调用前无法精确知道，因此不承诺费用硬封顶。

队列默认 poll 不删除；main commit 成功后 ackIds 才删除匹配结果并回收 snapshot。每批最多返回 10 项，未读结果保持；队列 100 项和 vault 8 MiB 达限时保留旧结果、停止/重试新工作，不静默丢弃唯一结果。configure/disconnect/uninstall/后台禁用都会清空待处理 queue/snapshots，避免 configure 移除旧 background 后绕过权限撤回判断；撤权同时取消旧工作/请求。无工具的 NO_ACTION/空结果不入队、不提醒，仍记录 processed/usage/job lastRunAt 并消费事件。失败行提供 status=failed、通用安全 error 与白名单 errorCode，main 可识别。JS 聊天/设置/历史归主模块保留。

Q10：仅 kind=job 完成时，持久化 {type:'job.executed',id:'job-executed-'+triggerId,createdAt} 与执行记录（包括 NO_ACTION），随后唤醒独立 WorkManager job-event 检查。sync 合并所有稳定 pending task/timer/job 事件并去重，不只保留 job.executed；done marks 防止旧 UI 事件重放。event/interval/condition 完成不产生 job.executed，避免反馈循环。消费事件后移除对应 pending event。是否响应仍受自主能力、事件订阅、窗口和预算约束。

notifications.enabled 默认 false。仅 requestNotificationPermission 明确请求 Android 13 POST_NOTIFICATIONS；configure/status/worker 不触发权限弹窗。结果先落盘，才以 NotificationManager 提示新分析、提案、失败；无工具的 NO_ACTION/空结果不提醒。自主提醒受窗口约束，明确 jobs 单独管理。锁屏只显示通用摘要，不显示模型/业务内容；关闭/撤权/卸载只清本顾问通知。[Android 通知权限](https://developer.android.com/develop/ui/views/notifications/notification-permission)。

## 修改路径

- mobile/src/ai-advisor-native.mjs
- mobile/tests/ai-advisor-native.test.mjs
- mobile/android/app/src/main/java/com/mindstellar/study/AdvisorPlugin.java
- 同目录 AdvisorVault.java、AdvisorCrypto.java、AdvisorPolicy.java、AdvisorProtocol.java、AdvisorHttp.java、AdvisorTls.java、AdvisorScheduler.java、AdvisorWorker.java、AdvisorNotifier.java
- mobile/android/app/src/main/AndroidManifest.xml：POST_NOTIFICATIONS、RECORD_AUDIO、MODIFY_AUDIO_SETTINGS 声明
- mobile/android/app/src/main/res/xml/advisor_network_security_config.xml：用户新增授权的设备 loopback-only 明文政策
- mobile/android/app/build.gradle：WorkManager 依赖
- docs/ai-advisor-native-report.md

## 实际验证

从项目根运行，未运行完整 web/mobile 套件：

| 真实命令 | RED / GREEN 记录 |
| --- | --- |
| node --test mobile/tests/ai-advisor-native.test.mjs | 初始 bridge 缺失 0/9 RED；该文件扩展到 24 cases 时 24/24 GREEN |
| node --test --test-name-pattern='notification' mobile/tests/ai-advisor-native.test.mjs | 动作/策略缺失 2 RED；纳入后续 24/24 GREEN |
| node --test --test-name-pattern='control-only\|timestamp parsing\|secret field variants' mobile/tests/ai-advisor-native.test.mjs | 新边界 0/3 RED；实现后 3/3 GREEN |
| node --test --test-name-pattern='wire mapping\|usage mapping\|Java redaction' mobile/tests/ai-advisor-native.test.mjs | 新协议/usage/脱敏分别缺失 RED；实现后 4/4 GREEN |
| node --test --test-name-pattern='wire tool arguments' mobile/tests/ai-advisor-native.test.mjs | JSON arguments 类型错误 1 RED；后续映射组合 5/5 GREEN |
| node --test --test-name-pattern='Q10' mobile/tests/ai-advisor-native.test.mjs | 事件生成/接线缺失，1 PASS / 2 RED；实现后 3/3 GREEN |
| node --test --test-name-pattern='real transport forwards' mobile/tests/ai-advisor-native.test.mjs | 真实 audio: Blob 路径 Invalid advisor audio base64，0/1 RED |
| node --test --test-name-pattern='audio\|aborted signals\|Q10\|real transport forwards' mobile/tests/ai-advisor-native.test.mjs | 最后验证 7/7 GREEN，约 9.3 秒，退出 0；涵盖 Blob 修复与 Q10 |
| node --test --test-name-pattern='review' mobile/tests/ai-advisor-native.test.mjs | 10 项审查回归先 RED；其中复合 var 的无效 fixture 已修正并重新确认真实缺失方法 RED |
| node --test --test-name-pattern='normalized secret\|config whitelist\|credential identity\|foreground connection\|HTTPS private\|tool whitelist' mobile/tests/ai-advisor-native.test.mjs | 6/6 GREEN，约 51.9 秒 |
| node --test --test-name-pattern='event merge\|failure result\|background persona\|static lifecycle' mobile/tests/ai-advisor-native.test.mjs | 2 PASS / 2 RED；事件合并、失败/静默队列策略 GREEN；另两项检查随后修正并验证 |
| node --test --test-name-pattern='review static\|background persona\|endpoint policy\|Java harness' mobile/tests/ai-advisor-native.test.mjs | 5/5 GREEN，约 48.3 秒；生命周期、worker 接线、人设、无 LAN 与 harness 负对照 |
| node --test --test-name-pattern='native snapshot uses\|real transport forwards\|notification permission\|aborted signals\|control-only' mobile/tests/ai-advisor-native.test.mjs | 5/5 GREEN，约 0.23 秒；真实共享投影、Blob、通知动作与取消控制 |
| node --test --test-name-pattern='static Android network XML' mobile/tests/ai-advisor-native.test.mjs | 新受限 XML 缺失，0/1 RED |
| node --test --test-name-pattern='static Android network XML\|endpoint policy\|HTTPS private' mobile/tests/ai-advisor-native.test.mjs | 实现后 3/3 GREEN，约 31 秒；静态 XML/manifest、真实 Java HTTP 凭据与 HTTPS 私网/DNS 边界 |
| node --test --test-name-pattern='TLS pinning' mobile/tests/ai-advisor-native.test.mjs | 新 TLS utility/生产接线缺失，0/4 RED |
| node --test --test-name-pattern='static native TLS pinning' mobile/tests/ai-advisor-native.test.mjs | 后续取消顺序检查 0/1 RED，原平台 disconnect 先于替代 socket 关闭；已修正 |
| node --test --test-name-pattern='TLS pinning\|review static worker' mobile/tests/ai-advisor-native.test.mjs | 最终 6/6 GREEN，42.2 秒，退出 0；实际 Java utility 路由/原始 TLS hostname、混合 A/AAAA 私网拒绝、TLS 失败清理、请求工厂/系统 verifier 不变、取消竞争与接线 |

当前 owned test 文件 51 cases，已再次冻结供 main 完整 native 回归与安全复审；新增部分分批验证，没有重跑完整文件或主代理完整 mobile suite。10 项 review 回归与另加人设回归均已有对应 GREEN；随后仅增加真实共享快照投影快测、用户授权的 loopback XML 回归及 TLS pinning 冻结例外。JS fixture 测真实 adapter/transport；Java policy/protocol/cipher/TLS utility 是读取实际源码的内存 JShell 执行，不是静态字符串假通过。TLS 仅替代外部 I/O connector/delegate：测试捕获真实 utility 传出的 IP、域名和绑定参数，使用无连接 Socket/SSLSocket，不连接外部 SSL 服务或导入 key。Android 接线另有显式 static assertions，不能当作 Android 设备运行证明。harness 的负对照确保断言失败、编译诊断不能冒充成功标记；Windows JShell 输入的非 ASCII 字符转换为等价 Java Unicode escapes，避免中文字符串被控制台代码页损坏。同步 JShell 会延迟后续报告输出，abort 窄测已 GREEN，不是已证实的 cancellation 挂起，未改为异步 harness。

必要 Java 编译，工作目录 mobile/android：

~~~powershell
$env:JAVA_HOME='E:\Projects\知星MindStellar\mobile\.toolchain\jdk21\jdk-21.0.12.1+1'
$env:ANDROID_HOME='E:\Projects\知星MindStellar\mobile\.toolchain\android-sdk'
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
.\gradlew.bat :app:compileDebugJavaWithJavac --offline --console=plain '-Pandroid.builder.sdkDownload=false'
~~~

最终 TLS pinning/取消顺序源码，以上命令 BUILD SUCCESSFUL in 3s（94 tasks，1 executed/93 up-to-date），退出 0，Java 实际重编译。首次 TLS 编译明确失败于 consumed-stream 重载的 @Override：Android SDK36 没有这个 JVM 方法；移除错误 override 标注、保留显式拒绝重载后编译 4s 成功，再修正取消顺序后最终 3s 成功。没有假定未来 Android API。此前 loopback XML/manifest 编译 30s（10 executed/84 up-to-date，资源/manifest 实际执行）；审查修复及人设 Java 编译 8s 成功。首次 offline 因 WorkManager 未缓存失败；一次去掉 --offline 的必要 compile 成功解析已声明依赖，当前已可 offline 编译。现有项目 .toolchain JDK21/Android SDK 可用，无依赖阻塞。未安装 JDK/SDK、未接受 license、未 assemble APK/release。存在旧 Notification.Builder API 的 deprecation 提示，无 Java 编译错误。

## 未验证与限制

- 未提供 key，未对厂商 API、余额、STT 服务声称实测。
- 未实际设备测试 Android Keystore、权限弹窗、后台进程回收/重启/强制停止、系统通知、网络取消；JVM AES-GCM 测试不等于 AndroidKeyStore 设备测试。
- 按用户新增授权实现受限网络安全 XML：base-config cleartextTrafficPermitted=false；仅 localhost 与 127.0.0.1 两项 domain-config 明确允许明文，includeSubdomains=false。manifest usesCleartextTraffic=false 并引用此 XML；合并后的 debug manifest 已核实保留二者。无自定义 CA、全局信任/TLS 绕过、debug 明文通配例外。loopback 指 Android 设备自身，不是 PC 的 172/192.168 私网；LAN/metadata/private 地址仍拒绝，HTTP 主凭据/STT 凭据仍拒绝。
- 当前 target36 使用上述显式配置，不依赖 Android17/API37 才加入的隐式 localhost 默认。此次未开放 ::1/ip6-localhost 或整个 127/8；官方 API37 localhost 描述不能当作旧设备 IPv6 配置已验证的依据。只验证 XML、合并 manifest、资源编译与 Java 策略，未声称实际设备的本地模型或端口已连通。[Android 官方网络安全配置](https://developer.android.com/privacy-and-security/security-config)。
- 原“只有 DNS 预检查、未实现 IP pinning”的描述已撤销：HTTPS 的 TLS/HTTP 数据连接已固定到经过审查的全部 DNS 地址，并保留原始 URI 的系统 hostname verification；混合私有 A/AAAA 在 utility 构造时、任何 connector 调用前被拒绝。未用 trust-all 或 verifier 绕过。仍未在实际 Android 设备/真实服务验证 SNI、证书失败、生命周期和连接池行为，需 main 安全复审后验收。
- 精确 API 边界：HttpsURLConnection 可以在调用 layered TLS factory 前自行再次解析并建立原 raw TCP；本实现关闭它、不会在该 socket 上握手或发送 HTTP/凭据。因此本次证明的是凭据/业务请求数据使用 pinned 地址，不承诺完全没有第二次解析或未审查地址的 TCP SYN/探测。若要求连初始 TCP 都不得触达未审查地址，现有公开 HttpsURLConnection SSL 工厂钩子过晚，需要另行批准可注入 DNS/TCP 的 HTTP 架构，而不是宣称当前已满足。
- 当前原生请求显式直连，不支持系统 HTTP/SOCKS 代理；VPN/OS 路由不受应用 connector 控制。connector 阻塞 connect 最多每个候选 IP 15 秒，取消后返回的 socket 会立即关闭；不声称具备 OS 级立即中断 DNS/TCP 的能力。
- models 当前原生只读首个列表页；手填模型保留。chat 是文本/工具调用，不是通用图片多模态或 streaming。
- Google thoughtSignature 可返回/传入原生请求映射；main 已报告 service 保留此可选元数据且其 coordinator 回归 GREEN，本模块没有改主 service，要求签名的模型仍未做真实 API 端到端验收。
- 没有移植完整 domain JS trigger evaluator 到 Android JVM；使用 native 日程/预算/事件判断及共享 domain 授权 context/tools，纯策略与 Q10 事件有 scoped parity 验证，其余设备时区/生命周期边界仍需主集成验收。

实现依据：[Android Keystore](https://developer.android.com/privacy-and-security/keystore)、[Capacitor 自定义 Android 代码](https://capacitorjs.com/docs/android/custom-code)、[WorkManager 版本](https://developer.android.com/jetpack/androidx/releases/work)。OpenAI Docs 核对后原生官方 Chat Completions 使用 max_completion_tokens，兼容端点保留 max_tokens；API key 不等于订阅额度。[官方 Chat Completions 参数](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)。

TLS 复核依据：[Android SSLSocketFactory layered socket/逻辑 peer API](https://developer.android.com/reference/javax/net/ssl/SSLSocketFactory)、[HttpsURLConnection 工厂与默认 hostname verifier](https://developer.android.com/reference/javax/net/ssl/HttpsURLConnection)。[AOSP RealConnection](https://android.googlesource.com/platform/external/okhttp/+/master/okhttp/src/main/java/com/squareup/okhttp/internal/io/RealConnection.java) 显示 layered createSocket、原域名 TLS extensions、handshake/verifier 后使用返回的 SSL socket/streams；它也是本次推断旧 raw socket 不承载 HTTPS 请求的官方实现依据，不当作所有 OEM/设备已实测。[AOSP Address 身份](https://android.googlesource.com/platform/external/okhttp/+/refs/heads/oreo-release/okhttp/src/main/java/com/squareup/okhttp/Address.java) 将 sslSocketFactory 纳入连接地址 equality；本次仍同时 Connection:close 并 finally 关闭请求 socket，不依赖跨请求池复用。master Address 链接工具不可访问，引用的是可核实官方 oreo-release 源码，未把它伪装成所有当前设备实现。
