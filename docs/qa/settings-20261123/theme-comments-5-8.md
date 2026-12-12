# 主题评论 5、8 验收

日期：2026-11-23。此记录仅覆盖主题风格与主题命名行；未部署。

| 评论 | 实现 | 实际验证 |
| --- | --- | --- |
| 5 | 原 `nature` ID 保留并显示为自然风；新增 `illustration` 插画风。自然风调整边框、圆角、阴影与标题分隔；插画风内嵌原创山峦、松树、落日矢量图，以三套配色区分卡片，文字区域保留遮罩。 | 真实 Chrome 中两风格可独立选择；插画风保存、刷新读回通过。高对比模式关闭装饰背景。1131 与 390 宽度、明暗主题无横向溢出。 |
| 8 | 常态显示主题选择和工具按钮；保存/复制时切换为命名输入、保存及取消，不再同时暴露两组操作。 | 两种宽度、明暗主题下验证常态工具栏确实隐藏，取消恢复，保存后命名区隐藏；自定义名称刷新后保留。 |

## 已安装旧版升级

浏览器测试读取已发布的 `tmp/mindstellar-account-sharing-2026-11-17.zip` 内真实主题包 **1.1.3**，写入实际 IndexedDB 包存储，通过正式 `createPluginLifecycle` 激活。旧版界面确有五种风格，选择自然插画风与山湖配色并保存。

随后使用新目录 **1.1.4** 创建新宿主并执行正式 `reconcile`（应用启动使用相同流程）：自动下载新主题包一次，保留 `installed / enabled`，版本变为 1.1.4，自然风仍选中，`mindstellar.theme-extension.v1` 存储字符串升级前后完全一致。界面显示六种风格；点击插画风并保存成功。整个流程未调用卸载或清理偏好。

已有用户加载新版应用后自动升级已启用的主题插件；已停用者在插件市场点击“启用”时通过相同版本检查更新。若页面仍运行旧的应用目录，正常刷新页面后才能发现新版本。没有增加额外更新入口，也未修改插件生命周期代码。

此升级测试使用真实旧包、包存储、生命周期和主题界面，应用外围使用测试夹具。最终完整应用/原生包整合由主任务执行；不将本项作为生产已发布证据。

## 证据

- `node --test web/tests/theme-appearance.test.mjs`：8/8。
- `node --test web/tests/theme-appearance-browser.test.mjs web/tests/theme-style-split-browser.test.mjs`：2/2；最终截图夹具修正后 `theme-style-split-browser.test.mjs` 单独重跑 1/1。
- `node --test web/tests/theme-upgrade-browser.test.mjs`：1/1，0 跳过，真实旧包缺失会报错。
- [升级结果](theme-upgrade-result.json)、[升级后风格选择](theme-upgraded.png)。
- [浅色桌面与命名行](theme-illustration-light-1131.png)、[深色窄屏插画](theme-illustration-dark-390.png)。

Web 主题包单独重建为 1.1.4，SHA256 `90b0e84e2567e61a5afafd6789d49c4f8e72711628424f67f84525f2a289994c`。Android 仅同步五个相关模块，构建脚本两端主题版本均为 1.1.4；本任务未运行共享构建或 Android 构建。
