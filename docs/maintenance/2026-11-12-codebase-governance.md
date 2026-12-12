# 2026-11-12 代码库治理检查与执行

最新状态见文末“第二轮（2026-11-13）”：旧权限迁移与课表循环依赖已修复，已重新构建 Windows/Android；桌面完整回归仍有 2 项既有兼容问题，尚不满足无阻塞发布条件。下文第一轮记录保留其当时结论。

范围：Web、Windows、Android、公告后台的源码、依赖清单、构建入口、同步、测试、文档和非依赖目录盘点。保留此前所有用户未提交改动；未提交、推送或部署。静态引用仅用于候选筛选，未以零引用或文件年代作为删除依据。

## 已执行

- 为独立知识库文档解析与课表导出补齐 `web/scripts/build-deferred.mjs`，纳入 `npm run build`。保留文件路径、全局接口、字体、格式支持与许可证注释。文档解析包由 5,065,048 缩至 2,740,125 字节，减少 2,324,923 字节；导出包减少 206 字节。
- 桌面分发准备提取为可测试的 `desktop/scripts/package-stage.mjs`。只排除 6 个确定为开发用途的构建/测量脚本，以及未被当前运行时引用的原始品牌母版；透明 Logo、字体、协议、资源出处文档和所有现有运行模块均保留。母版在源码仓库保留。实测准备目录少 1,254,941 字节；所有抽查运行文件逐字节一致。
- 桌面中间目录由本次创建，成功或失败后都在 finally 中清理。删除前校验真实路径、父目录及专用前缀，失败不会留下源码副本堆积。成品输出目录与覆盖策略不变。
- 移动同步删除第二次 vendor 全量复制：完整 assets 复制已包含 vendor；两次同步、资源字节和来源说明保留、源哈希错误拒写验证均通过。未强制同步当前 Web 到较早的移动页面，以免改变现有移动功能。
- 清理设置搜索改版后不再匹配 DOM 的 4 条旧 CSS 规则；没有改变当前样式。
- 删除根目录空 package-lock.json（96 字节）：根目录不存在 package.json、packages 为空，四个实际应用包各有自己的依赖清单和锁文件。删除 Web package.json 中指向不存在 index.js 的 main 元数据。
- 修复知识库导入测试以工作目录拼接输出路径的问题，统一相对测试文件定位，防止再产生 web/web/test-results。既有历史截图没有删除。
- 更新已移除“页面”设置的旧断言，保留其余设置契约。没有移除权限安全测试来制造全绿。
- 修正两份产品文档的过期“公告尚未上线”表述，转向当前公告接通记录；历史验收记录仍保留。
- 本次移动构建写入全新独立目录，验证后按精确路径清理；没有清理 www、APK、用户数据或已有工具链。

体积口径：上述文档包优化与分发排除合计约 3.58 MB（十进制）有效载荷减少；不是安装包压缩后测量值，也不代表系统 Electron/Android 运行库下降。没有重打 Windows 安装包或 Android APK。构建脚本重建其他已有输出，未改其功能。

## 检查发现与保留理由

| 优先级 / 置信度 | 发现 | 处理 |
| --- | --- | --- |
| 高 / 高 | ai-advisor-domain.mjs 的旧配置迁移会补齐 LIBRARY_CAPABILITY_NAMES；与 ai-advisor-settings-tools.test.mjs 的“不静默扩展已保存能力”约束冲突 | 保留失败测试并记录。要解决需明确旧版本权限迁移政策；本轮未改变后端授权行为 |
| 中 / 高 | timetable-importers 与 pdf-timetable-adapter 存在循环导入，移动镜像同样存在 | 相关解析测试通过。拆分共享行解析模块会涉及多平台同步，未在体积清理中擅自改架构 |
| 中 / 高 | 桌面与 Web 使用不同 personal-server / 授权后端，移动端还处于较早版本 | 都有真实入口和测试，不能合并为“重复代码”或直接同步覆盖 |
| 中 / 高 | 独立 knowledge-pdf-runtime.js 仍缺少清晰独立重建入口，另有嵌入式 knowledge-package-entry | 保留现有运行包；未来统一构建应专门核对 PDF worker、离线和字体契约 |
| 中 / 高 | 主 HTML 约 350KB，部分模块密集单行，平台镜像多 | 记录为结构债务，未按行数机械拆分 |
| 中 / 高 | 移动 Vite 对经典脚本不打包、主块 >500KB 有提示 | 经典脚本由 public 原样分发，构建成功；不得随意改成 module 改变执行顺序 |
| 低 / 高 | 测试重复截图与旧输出目录仍存在 | QA 文档明确区分各轮来源，有的要求保留；不以内容相同删除证据 |
| 保留 / 高 | 历史 HTML、archives、性能 baseline、个人 backup JSON、.playwright-mcp 下未知 HDF | 恢复/验收/未知用户数据，未删除也未读取学习备份内容 |
| 待核实 / 中 | 静态扫描无直接引用的 @fontsource、@capacitor/android、react-dom 等 | 分别涉及字体来源、原生平台和框架/peer。没有按扫描结果卸依赖。公告模板另有 resolver/date-fns 候选，需连同模板扩展和 peer 生命周期核对 |

## 验证与证据

- Web 完整生产构建通过（imports、plugins、workspace、knowledge-formats、deferred）。
- 移动 Vite 生产构建通过，输出写到本次独立目录；Android 原生、iOS、macOS/Linux 安装未验证。
- 51 项定向回归通过：桌面分发、IPC、HTTP 边界、插件文件、移动同步、公告发布领域、真实离线知识库保存重开与 Office 解析、课表 PDF/Excel/JSON 导出、当前产品界面与交互。
- 扩展领域回归覆盖 130 个测试文件。首次 962 项：958 通过、2 跳过、2 失败；其中设置页面旧断言已更正。续跑复验仍为 962 项：959 通过、2 跳过、1 失败（权限迁移），无取消项；最终结果见 tmp/governance-domain-tests.tap。不将该结果记为全绿。
- 清单：tmp/governance-inventory.json；静态候选与循环导入：tmp/governance-source-audit.json；分发字节与排除项：tmp/governance-package-report.json；移动构建摘要：tmp/governance-mobile-build.json。
- 原始扩展回归日志保留为 tmp/governance-domain-tests.initial.tap，最终日志不覆盖初次失败证据。

### 2026-11-13 续跑复验

- `npm run build`（工作目录 `web`）通过，日志：`tmp/governance-web-build-final.log`。重新生成的文档解析包仍为 2,740,125 字节；桌面准备目录再次核验排除 1,254,941 字节。
- 移动端使用 `npm run build -- --configLoader native --outDir <本次新建临时目录>` 通过，共 389 个文件、48,203,742 字节；日志：`tmp/governance-mobile-build-native.log`。默认配置加载方式因当前执行环境拒绝写入 `node_modules/.vite-temp` 而失败，改用本地 Vite 支持的 native 加载方式，未修改项目配置。两次新建的输出目录均经过父目录和前缀校验后清理。
- 以下定向命令 26/26 通过，日志：`tmp/governance-targeted-verified.tap`。这是对先前 51 项定向验证的重叠复验，不相加为独立用例数。覆盖桌面资源逐字节比较、移动重复同步与拒绝错误源哈希、知识库导入/保存/重开、CSV/代码/数学/EPUB、课表导出、产品中心交互及设置契约。

  ```powershell
  node --test --test-concurrency=2 desktop/tests/package-stage.test.mjs mobile/tests/ai-web-sync.test.mjs web/tests/knowledge-formats-browser.test.mjs web/tests/knowledge-import-browser.test.mjs web/tests/timetable-exports.test.mjs web/tests/product-center.test.mjs web/tests/settings-shell-contract.test.mjs
  ```

- 首次受限环境执行该组用例为 21 通过、5 失败，原因包括 Windows 进程树读取被拒绝与测试凭据库不可用；日志保留在 `tmp/governance-targeted-final.tap`。经执行权限审核后原命令全部通过，没有为通过测试而削弱进程清理或凭据保护。
- `node tmp/governance-domain-run.mjs` 再次运行上述 130 个领域文件，得到 959/2/1 的通过/跳过/失败结果。`node --test web/tests/ai-advisor-settings-tools.test.mjs` 独立复现同一失败：缺少 `libraryPermissionsVersion: 1` 的旧配置被加入 10 项知识库能力；其余 6 项设置权限用例通过。该迁移是否应补齐能力需要单独明确政策并修复，未改失败断言。
- 已检查最新桌面知识库、窄屏深色导入弹窗、窄屏产品设置截图；相关浏览器行为断言通过。截图位于 `web/test-results/task-6-knowledge-formats-desktop.png`、`web/test-results/knowledge-import-narrow-dark.png`、`tmp/product-center-narrow.png`。
- 本轮没有重新打包或安装 Windows/Android 成品，也没有进行 iOS、macOS、Linux 运行验收；公告后台依赖仅做引用与模板用途审查，没有升级或删除待核实依赖。

恢复机制、用户资料、数据库、备份、已有发行包、凭据、插件权限边界与公共接口均未做删除或迁移。此次是已验证部分的治理，不宣称全项目所有平台或所有浏览器测试全部通过。


## 第二轮（2026-11-13）：权限修复、实际清理与三端复验

对应本轮用户要求 1 / 2 / 3。沿用原文档，不另起平行治理方案；没有提交、推送、部署或覆盖已有发行目录。除要求 1 的权限语义修正外，不改变产品 UI、桌面宿主或后端业务行为。

### 1. 旧知识库权限迁移

- `advisor-module-policy.mjs` 统一迁移、单项编辑和运行时判断：已有 `capabilities` 是授权依据，包括空数组；格式损坏的列表按拒绝处理。没有列表时，只有“没有知识库权限版本标记且旧配置明确 `permissions.plugins === true`”才沿用旧版全局授权。缺少版本标记本身不是授权；已有版本却丢失列表时不补权。
- 显式全局关闭继续拒绝执行；自主调用必须同时满足普通授权和自主授权。`library_update` / `library_format` 仍只能形成待审核建议。修改某一项不再附带授予其他知识库能力。
- 新建默认配置与旧数据加载分别处理。没有原始授权证据的加载不补知识库能力；新建流程保留原有默认设置。已保存的版本 1 列表无法区分手动授权和早期错误补权，因此不臆测撤销；这次修复阻止后续静默扩权，不宣称恢复所有历史用户的真实授权意图。
- Web、Windows 共用 Web 源；移动 `src/modules` 与 `public/modules` 同步修复。5 个相关模块三份 SHA-256 一致。Android 原生后台没有实现知识库工具，仍按显式支持名单拒绝，不新增原生工具能力。
- 重新生成官方 AI、知识库、技能树插件及目录，版本递增到 1.1.2，避免已安装缓存只认版本而继续使用旧代码；主题插件保持 1.1.1。没有引入新权限 schema 或新迁移版本。
- 新增跨平台执行测试，扩充迁移测试；原“不静默扩展已保存能力”安全断言保持。RED 5 项失败证据为 `tmp/governance-r2/permissions-red.tap`；最终权限及导入相关 45/45 通过（`platforms-import-verified.tap`）。真实浏览器验证安装、旧配置加载、单项勾选、重开、全局撤销和实际调用；打包 Windows 也验证了保存列表缺少知识库授权时执行被拒绝。

### 2. 实际删除、依赖及循环导入

- 实际删除 9 个文件、85,011 字节：8 份已有相同 SHA-256 替代件的重复证据，以及 1 份已完成且被现有设计/执行记录取代的 AI UI 实施计划。逐项原路径、替代件、引用和哈希见 [清理清单](2026-11-13-cleanup-manifest.json)。更新执行记录及技能树验收报告的直接引用；历史 JSON 测量记录保留原样。
- 公告后台 `@hookform/resolvers` 无源码、动态加载或模板使用入口，已从 `package.json`、锁文件及实际安装目录删除：436 文件、1,165,214 字节。清单与锁文件根依赖一致，安装目录不存在；隔离生产构建成功。没有运行会重新添加 201 个可选包的全量 prune，没有升级其他依赖。`date-fns` 因 `react-day-picker` / `@base-ui/react` 的真实使用保留。[依赖清理清单](2026-11-13-dependency-cleanup.json)。
- 上述是磁盘上既有内容实际减少 **1,250,225 字节**，不以 `.gitignore`、搬入 archive 或仅删除清单代替清理。
- 476 个保留候选及理由见 [保留清单](2026-11-13-retained-artifacts.json)。保留不同内容的 24 份嵌套截图、历史恢复/启动失败基线、两个完整恢复 ZIP、来源不明的 110,653,030 字节 HDF、个人备份及学习数据。没有凭年代或名字推断其过期。
- 抽取 `timetable-import-rows.mjs` 承担共同的行识别/整理职责；PDF 适配器直接依赖它，原 importer 公共导出保留。Web / 移动源 / 移动 public 均打断原循环；扫描的 168 / 166 / 166 个模块没有循环（`cycles-after.json`）。现有 26 项解析回归保持通过。
- 移动 prebuild 复用现有 3 个构建脚本，以 `--mobile` 从移动自己的源生成移动 public；共享学校/节次定义仍取 Web academic-bridge。README 明确构建前安装 Web 锁定依赖。没有把较新的整套 Web 页面覆盖移动快照。
- 导入浏览器测试生成的 Excel/JSON 改用系统临时目录并随测试清理；固定输入 fixture 保留。Windows 打包支持独立输出目录，默认输出与不覆盖策略不变。
- 清理本次自建的 Android 构建/项目副本、Gradle 缓存、Electron 临时 ZIP、公告构建副本、桌面测试 profile。删除前校验绝对路径和重解析点；公告依赖 junction 单独移除，原依赖目录保留。共 517,189,597 字节，本项只算本次中间产物回收，不计入上述仓库瘦身。明细 `tmp/governance-r2/intermediate-cleanup.json`。最终 Windows、APK、移动 Web 资源和验证日志保留。

### 3. 构建、回归和发布前置条件

所有第二轮原始日志在 `tmp/governance-r2/`，初次失败不覆盖。

| 验证 | 结果与证据 |
| --- | --- |
| Web 生产构建 | `npm run build --prefix web` 通过；`web-build.log` |
| 移动 Web 生产构建 | `npm run build --prefix mobile -- --configLoader native --outDir ../../tmp/governance-r2/mobile-dist` 通过，含 prebuild；`mobile-build.log` |
| Windows x64 | 独立输出目录真实打包成功；使用已安装的 Electron 44.7.0 离线 ZIP；`windows-build-offline.log`。没有关闭 Electron 安全沙箱 |
| Android | JDK 21 / 本地 SDK，隔离工程和 buildDir，Gradle `--offline --no-daemon assembleDebug` 成功，217 项任务；`android-build.log`。APK v2 调试签名验证通过；`apk-signature.log` |
| 公告后台 | 去掉 resolver 后，在不含环境密钥的副本执行 `npm run build` 成功，3 个路由；`announcement-build.log`。未部署 |
| Web 领域回归 | 131 文件、969 项：967 通过、2 跳过、0 失败；`node tmp/governance-r2/domain-run.mjs`，`domain.tap` |
| 浏览器定向回归 | 12/12 通过；`browser-final-authorized.tap`。覆盖 Web/移动旧授权、模块设置、6 项真实导入和插件宿主；受限环境不能查询浏览器进程树的失败另保留在 `browser-final.tap` |
| 移动测试 | 首次 98 项：97 通过、1 失败（测试抽取 facade 时缺少闭包变量）；补齐测试夹具后对应文件 13/13 通过，`mobile-share-verified.tap`。没有再跑整个移动套件，不把两个日志的数量相加。原生 Java 权限拒绝等其余用例在首次全量中通过 |
| 桌面测试 | 全量 33 项：31 通过、2 失败，`desktop-tests.tap`。修正插件激活前等待 native bridge 的旧夹具后，实际成品的权限拒绝、沙箱/CSP、模型调用、连接切换、错误处理、凭据加密及无 IPC 的知识库子窗口断言通过；末尾返回主页仍失败，`native-window-reviewed.tap`。整个用例仍记失败 |
| 成品一致性 | Windows ASAR 与 APK 分别核对 12 个模块/脚本/插件包，全部逐字节一致；5 个源模块三方哈希一致。详情 [成品核对与字节变化](2026-11-13-artifact-verification.json)、`windows-embedded.json`、`android-embedded.json` |

浏览器最终命令（需正常 Windows 进程权限，以管理测试自身进程）：

```powershell
$env:MINDSTELLAR_MOBILE_TEST_ROOT = (Resolve-Path 'tmp/governance-r2/mobile-dist').Path
node --test --test-concurrency=1 web/tests/advisor-permission-browser.test.mjs web/tests/import-center-browser.test.mjs web/tests/settings-module-integration-browser.test.mjs web/tests/plugin-host-browser.test.mjs
$env:MINDSTELLAR_PACKAGED_QA = '1'
$env:MINDSTELLAR_PACKAGED_DIR = (Resolve-Path 'tmp/governance-r2/windows-dist/MindStellar-win32-x64').Path
node --test desktop/tests/native-window.test.mjs
node --test mobile/tests/timetable-share-service.test.mjs
```

成品（均未覆盖历史发行目录）：

- Windows：`tmp/governance-r2/windows-dist/MindStellar-win32-x64/MindStellar.exe`，整个目录 427,653,256 字节（不含已清理 QA profiles）。ASAR 42,248,759 字节，SHA-256 `c2ca5255d362c62f276b488b3c98a716d968d3384f140844bafa5df633009bf6`。
- Android：`tmp/governance-r2/android-dist/app-debug.apk`，51,364,132 字节，SHA-256 `b191dbaaf090332c223ce00337482273b811048e547652aad32071897e921228`；包名 `com.mindstellar.study`，min SDK 24、target SDK 36，Android Debug 证书。未安装真机、未验证原生 WebView 全流程、不是正式签名发行包。
- 移动 Web 资源：`tmp/governance-r2/mobile-dist`，48,403,382 字节。

体积不能混算：第一轮文档解析包仍是 5,065,048 → 2,740,125 字节；本轮权限修复和重建会令部分包略增，移动两个插件各约 +99 KB（详细前后值在成品清单）。Windows 当前 Web 分发准备从 43,120,450 变为 41,864,131 字节，排除 1,256,319 字节，均为构建脚本或保留在源库的原始品牌母版。以上不代表 Electron 运行库、APK 压缩体积或整个安装包同比减少。没有可比的本轮改动前同配置 APK/Windows 成品测量，不编造安装包差值。

**仍需解决的发布条件：**

1. 桌面内置本地 Web 入口不能下载官方插件：入口 200，带有效会话请求 `plugins/ai-advisor.mindplugin` 得到 404，文件实际存在。`desktop/modules/personal-server.mjs` 静态白名单缺少 plugins 与 `.mindplugin` 类型，另有旧 CSP 约束；证据 `desktop-web-blocker.json` 和 `desktop-tests.tap`。本轮按“不改变其他后端业务”的边界未扩充白名单。
2. 桌面独立知识库窗口点击主页使用 `./`，宿主只把完整入口 HTML URL 识别为回到原窗口，因此操作被拦截。已等待当前 `knowledgeWorkspace` 就绪后实际重现，`native-window-reviewed.tap`；本轮未改桌面导航或知识库产品行为。需修复后重跑完整 native-window 回归。
3. Windows 正式签名/安装升级、Android 正式签名与真机验收、真实供应商账号连通性未验证；iOS/macOS/Linux 不在本轮实测范围。两个桌面兼容问题与上述发布验收完成前，不宣称三端全部通过或可直接正式发布。
