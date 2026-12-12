# CI 基线（2026-12-12）

记录 [CI](../../.github/workflows/ci.yml) 建立时各测试的实测结果，用来解释工作流里哪些作业会失败、哪些只做记录。
全部在本机 Windows、Node 22 下运行，工作树为提交 `746c3ee`。

## 会失败、因此设为 `continue-on-error` 的作业

这些作业只报告结果，不阻止合并。失败项修好后应把它移回对应的强制作业，并删掉这里的条目。

### Web 测试（不启动 Chrome）

| 测试文件 | 结果 | 原因 |
| --- | --- | --- |
| settings-shell-contract.test.mjs | 11 项中 3 项失败 | 断言主页面的设置入口结构，与当前 HTML 不符 |
| soft-ui-contract.test.mjs | 2 项全失败 | 断言 soft UI 运行时的加载方式，与当前页面不符 |
| import-runtime-contract.test.mjs | 4 项中 1 项失败 | 可选的状态日期元素缺失时启动崩溃 |
| university-http.test.mjs | 1 项全失败 | 浏览器安装包的下载响应是 JSON，测试期望 `application/zip` |
| browser-workspace-package.test.mjs | 2 项中 1 项失败 | 插件包校验失败：`插件校验失败，请重新安装知星 Browser。` |
| flow-report.test.mjs | 7 项中 1 项失败 | `host.addEventListener is not a function`（learning-heatmap） |

其余 157 个不启动 Chrome 的测试文件通过，由 `web-unit` 作业强制执行。

### Web 测试（Chrome）

307 个测试文件里有 144 个会启动真实 Chrome。完整跑一遍时，Chrome 进程清理会报
`Windows owned-process termination failed`（SIGTERM 后进程没有在限时内退出），
一次运行因此中断，没有拿到完整结果。单独跑时能复现的失败：

- ai-advisor-integration.test.mjs：3 项失败
- account-avatar-integrated-browser.test.mjs、account-identity-browser.test.mjs、ai-advisor-plugin-browser.test.mjs：各 1 项失败

`web-browser` 作业因此只做记录。

### 桌面

`personal-web.test.mjs` 失败：完整网页发现后端、切换已保存模型并在刷新后恢复的断言不成立。
`native-window.test.mjs` 单独跑通过，但要下载 Electron 二进制，和它放在同一个记录作业里。
其余 6 个桌面测试文件通过，由 `desktop` 作业强制执行。

### 移动

| 测试文件 | 原因 |
| --- | --- |
| android-assets.test.mjs | 复制出的离线插件哈希与清单不符 |
| shared-module-parity.test.mjs | `mobile/src/modules` 缺少一批 web 模块（账号、浏览器侧栏等） |
| ai-advisor-native.test.mjs | 在并发运行时以退出码 143 中断；单独跑 9 项里 8 项通过 |

其余 12 个移动测试文件通过。`mobile` 作业先跑 `npm run build`（实测通过），再强制执行这 12 个。

## 构建

- `npm run build`（web/）通过，且第二次构建与第一次逐字节一致。
- `npm run build`（mobile/）通过。Vite 提示主块超过 500 KB，这是既有情况，不影响退出码。

## 已知限制

- 所有作业都跑在 `windows-latest`。Web 测试的 Chrome 清理和桌面的 DPAPI 凭据存储都依赖 Windows，
  不能直接换 Linux runner。
- 移动作业的构建会改写 `mobile/public` 和 `mobile/src` 下的生成文件，所以它不能和桌面作业共用同一次检出。
  当前每个作业各自检出，没有这个问题。
- `web-browser` 作业的结果受本机 Chrome 进程清理的稳定性影响，一次失败不代表功能回归。
