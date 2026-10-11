# Windows 内置模型连接实施计划

依据：2026-10-08 用户要求删除助手、修复五处批注，并确认使用 Windows 应用内置 ChatGPT 登录。

目标：取消配对与独立助手；点击登录后使用官方授权，回到应用、读取模型、测试并显示真实连接状态。

架构：现有网页作为界面；Windows Electron 主进程管理授权回调、加密凭据和模型请求，窄 IPC 不暴露 Node。纯 HTML 使用直接 API 请求，密钥仅驻留本次页面会话；Android 保留原生 API 接入。

## 工作项

- [x] 直接连接：新增无助手传输测试，确认 RED；迁移共享供应商协议与后台投影模块；实现内存网页连接和原生桥接；确认 GREEN。
- [x] Windows 应用：创建主进程、隔离预载、凭据和官方 OAuth；测试回调状态/PKCE/身份、撤销、失败状态、取消、IPC 来源边界；打包并启动检查。
- [x] 界面：删除配对区、固定带文字的应用按钮、真实连接提示及错误展开、五家优先厂商折叠、柔和星形图标；回归与截图验证。
- [x] 官方素材：联网获取官方标识、记录来源，迁移到 assets/vendor；支持矩阵明确订阅权限，不借用 Cookie 或其他客户端令牌。
- [x] 清理与交付：先精确归档旧助手源文件与其测试，再删除运行模块；不动用户旧凭据；更新说明；网页/桌面/移动回归、构建、独立审查。

## 接口与检查重点

连接状态分离 runtimeAvailable / configured / connected / connectionStatus / error。保存配置不等于模型验证成功；失效授权和网络失败必须撤销绿色状态。authBegin 由原生打开系统浏览器，authStatus 只返回脱敏账户；模型读取后选择可访问模型并完成 testConnection。

重点检查：晚到回调与取消，错误信息泄露，切换提供方仍使用旧凭据，页面刷新丢失内存凭据却保持绿灯，定时任务权限撤销后仍发送旧上下文。

约束：原始根目录 HTML 保持不变；无 Git 仓库，禁止提交/推送/发布；不替用户登录或发起真实付费调用。厂商未开放此产品形态的订阅授权时不伪装支持。

## 2026-10-08 最终本地验收

本阶段在上述边界内完成。真实账户、生产应用资格与实体 Android 不属于本次已通过的自动化验收；不将外部资格或历史助手测试计为通过。执行记录保留在 `tmp/oct8-closeout-ledger.md`。

### 成品与使用

Windows x64 本地成品：`desktop/dist/MindStellar-win32-x64/MindStellar.exe`。必须保留整个 `MindStellar-win32-x64` 目录；无需另装 Node、启动助手或配对。此为未签名、未发布的本地构建，不是安装器。

设置 → 插件 → 安装 AI 顾问 → AI 顾问设置 → 模型连接。API Key 选择厂商并保存/应用后测试。ChatGPT 选择 OpenAI 与 ChatGPT 套餐，点击官方 `Continue with ChatGPT`，由用户在系统浏览器自行授权；原生回调之后读取账户可访问模型、选择并测试。授权和保存本身不会显示绿灯。当前未用真实账户验证，产品准入由 OpenAI 决定；详见 [官方资格](https://developers.openai.com/siwc/quickstart) 与 [厂商支持矩阵](ai-provider-support.md)。

网页仍可直接打开 `web/知星MindStellar-v1.0.html` 使用 API Key，密钥仅在本次页面会话内存。Windows 与浏览器数据不自动迁移，换环境前先导出备份，再导入。

### 完整回归与构建

下列命令在相应目录真实执行，均观察到进程 exit 0；不使用之前的部分通过或取消运行作为结果。

| 目录 / 命令或检查 | 最终实测 | 日志 / 证据 |
| --- | --- | --- |
| `web` / `npm test` | 460/460；failed/cancelled/skipped 均为 0；198422.4585 ms | `tmp/oct8-closeout-web-recheck.log` |
| `mobile` / `npm test` | 96/96；failed/cancelled/skipped 均为 0；168699.0569 ms | `tmp/oct8-acceptance-mobile.log` |
| `desktop` / `$env:MINDSTELLAR_PACKAGED_QA='1'; $env:MINDSTELLAR_VISUAL_QA='1'; npm test` | 3/3；failed/cancelled/skipped 均为 0；31979.168 ms；直接启动当前 EXE，未包装产品 IPC 处理器 | `tmp/oct8-acceptance-windows.log` |
| `web` / `npm run build` | 成功，workspace 883.1 KB | `tmp/oct8-closeout-web-build.log` |
| `mobile` / `npm run build`、`npx cap copy android` | 构建 18.32s；copy 1.29s；原有大 chunk 警告保留 | `tmp/oct8-closeout-mobile-build-recheck.log`、`tmp/oct8-closeout-mobile-copy-recheck.log` |
| `desktop` / `npm run build` | Electron 44.7.0 win32 x64，ASAR 打包成功 | `tmp/oct8-closeout-desktop-package-cached.log` |
| 成品源码一致性 | 实际打包的 72 份源码/模块/脚本/资源逐一字节相同；无 companion 文件 | ASAR 与当前 `desktop` / `web` 构建输入比较 |
| 移动端同步 | 45 份共享模块、三处 48 次脚本/官方资源比较、3 次知识库比较，均无差异 | public、www、Android assets；知识库仅平台返回文件改为 `index.html` |

Windows 首次下载 Electron 遇到 ECONNRESET；使用 packager 的 `electronZipDir` 读取本机已安装 44.7.0 的官方 ZIP 缓存后构建成功。可选环境变量 `MINDSTELLAR_ELECTRON_ZIP_DIR` 只影响构建下载来源，不更换运行时、不修改发布权限。未生成 APK，未新增 Android OAuth，也未把 JVM/资源构建当作真机验收。

### 需求与最终复核修正

| 需求 / 问题 | 实现与覆盖证据 |
| --- | --- |
| 删除独立助手与配对 | 无 HTTP 助手、配对 UI 或固定端口；浏览器内存直连与 Windows 窄 IPC；无助手传输及原生窗口测试 |
| 右下应用设置 | 文本按钮对所有设置草稿生效，包括保存为暂停的定时任务草稿；成功才清草稿，失败和晚到编辑保留；避开拖动后保留位置的启动入口，不改变其坐标；设置/实际布局回归 |
| 真实状态、原因及安全错误 | configured 与 verified 分离；悬停及点击显示白名单原因；`/models` HTTP 403 同时撤销运行时与服务绿灯，但不丢弃凭据；新增两处 RED→GREEN 回归 |
| 五家优先卡片与折叠 | OpenAI、Anthropic、DeepSeek、GLM、Google Gemini 排前，其他可展开；本地官方 Logo 解码与主题资源回归，出处与商标限制记录在 `assets/vendor/sources.json` |
| 柔和星形启动入口 | SVG 星形与既有拖动/停靠/对话行为保留；正式 907px 与 390px 成品截图和窗口测试 |
| 旧后台事件权限 | 恢复加密记录时先重新投影并保存，再启用调度；merge 对旧/新事件整体重新投影，只保留获准类别与最少字段；两处历史数据 RED→GREEN 回归 |
| OAuth 竞态与原生安全 | 签名 JWT、真实回环 HTTP、PKCE/state/nonce、JWKS/身份、刷新/撤销及取消落盘回退测试；14 项授权回归含在 Web 460 项内；实际 DPAPI、无 renderer Node、CSP 阻止 eval、主窗口/main-frame IPC 边界 |
| 知识库重载与返回 | 独立无 opener/Node/模型 IPC 的子窗口；同一知识库 URL 可重载，ERR_ABORTED 不误关窗口；实际 EXE 重载后返回关闭子窗口；移动端真实复制页面返回 `index.html` 回归 |

最后两项复审遗留问题的新增核心回归先为 39 pass / 4 fail，再为 43/43 GREEN：`tmp/oct8-review-residual-red.log`、`tmp/oct8-review-residual-green.log`。知识库问题由实际原生进程确认 ERR_ABORTED 原因并修复；应用按钮碰撞也有独立 RED→GREEN。独立审查报告完成后已关闭，不借审查扩展新功能。

### 成品视觉验收

实际当前 EXE 的 907×676、390×844 CSS 视口，Windows 显示缩放下图像分别为 1134×845、488×1055；未编辑或重采样截图。

- [五家模型连接](../web/demos/ai-native-models-907.png)
- [宽屏官方登录](../web/demos/ai-native-login-907.png)
- [窄屏官方登录](../web/demos/ai-native-login-390.png)

已逐张检查：五家官方标识加载、官方登录按钮可见、右下文字按钮可见且命中测试通过、与启动入口不相交、无横向溢出，运行异常为 0。截图未触发真实登录。QA 使用仅限本次生成配置目录的原生测试窗口；测试专用 Inspector 校验启动 PID，窗口透明、离屏、无焦点/任务栏/鼠标输入，不在产品中增加截图 IPC。早期截图/后续请求超时诊断不计为通过；最终未包装处理器的完整运行已通过，不延长 120s 测试上限或删除产品断言。

### 文件完整性与恢复

| 文件 | SHA-256 |
| --- | --- |
| `desktop/dist/MindStellar-win32-x64/MindStellar.exe` | `E7F8ABBE673ADF83A80B6B206462F55464A42B5EAE31A04B876EF8C0D6E49A52` |
| `desktop/dist/MindStellar-win32-x64/resources/app.asar` | `3431762FF4DD9B7378EA82CF9D121A2AF45A83C08304D2C6B427C9024CE29520` |
| 原始根目录 `知星MindStellar-v2-streak.html` | `2497D5CC166B016892AA4556FC12CAB3559B1C19EC8BAF7ABC34F3E85F94FEFC`，未修改 |

旧助手实现与配套资源已归档后移除；旧传输测试和厂商说明已替换为当前实现版本。20 份原文件可从 `tmp/removed-companion-2026-10-08-full-paths.zip` 按原相对路径恢复；不含用户凭据。用户系统目录中的旧凭据没有删除，新应用没有自动导入旧令牌。

最终测试退出后，将交付目录里的 12 份本阶段隔离 QA 配置可恢复地移至 `tmp/packaged-qa-profiles-2026-10-08`；交付目录不含这些测试数据，没有清理用户 AppData。

本目录不是 Git 仓库，交付状态为本地文件与可运行目录，未初始化仓库、提交、推送、创建 PR 或发布。未验证真实 ChatGPT/API/STT 账户、商业/私有应用准入、云付费调用、实体 Android、OS 通知实际可见效果。Claude/GLM 等仅保留本产品适用的官方 API 路径；不借用其他客户端令牌或宣称个人订阅可转用。
