# 自然风与插画风批注验收（2026-11-25）

本记录对应本轮浏览器批注 1、2。主题包版本为 **1.1.7**；此处记录本地实际应用验收，线上部署状态由本轮发布记录单独说明。

| 原编号 | 实现结果 | 实际验证 |
| --- | --- | --- |
| 1 自然风 | 导航采用深绿半透明材质、象牙白文字和草绿选中标记；计时使用轻字重和细进度环。桌面上计时位于主视区，任务与目标位于右侧，日志位于下方。有背景时计时区使用无硬边光影，保留连续景色；无背景时恢复清晰的雾面容器。 | 真实添加 3 项任务、开始及暂停计时；1440/390 宽度、浅色/深色、无背景、高对比；保存、刷新、停用扩展。已有林间背景的来源、位置、浓度及遮罩在切换风格后保持一致。 |
| 2 插画风 | 使用 4 组原创透明水粉插画：目标对应温室生长、专注对应阅读角、任务对应纸卡与几何台阶、日志对应旅行手记。按功能分别放置在目标内容侧、任务标题旁、专注区和日志阅读区；移除通用卡片上的重复山水横幅。纸色表面和蓝灰控件与素材统一。 | 实际安装的离线主题包包含且解码 4 张不同素材；学习钟分别渲染 4 个图案，文字及操作区保留独立空间；浅深色、1440/390、20px 字号；主要按钮对比度至少 4.5:1，高对比模式取消装饰，停用插件清理样式。 |

## 截图

- [自然风：连续草甸光影，浅色桌面](qa/theme-redesign-20261125/nature-meadow-light-1440.png)
- [自然风：深色桌面](qa/theme-redesign-20261125/nature-meadow-dark-1440.png)
- [自然风：390px 窄屏](qa/theme-redesign-20261125/nature-meadow-light-390.png)
- [自然风：保留原林间背景及浓度](qa/theme-redesign-20261125/nature-existing-forest-1440.png)
- [自然风：无背景](qa/theme-redesign-20261125/nature-no-background-1440.png)
- [自然风：高对比](qa/theme-redesign-20261125/nature-high-contrast-1440.png)
- [插画风：浅色桌面](qa/theme-redesign-20261125/illustration-light-1440.png)
- [插画风：深色桌面](qa/theme-redesign-20261125/illustration-dark-1440.png)
- [插画风：390px 窄屏](qa/theme-redesign-20261125/illustration-light-390.png)
- [插画风：窄屏深色 20px 字号](qa/theme-redesign-20261125/illustration-dark-20px-390.png)
- [整站机器验收结果](qa/theme-redesign-20261125/results.json)

## 素材与兼容性

4 张功能插画及可选的「草甸晨光」均为本轮使用 imagegen 生成的原创素材。插画以带透明通道的 640 × 640 WebP 保存，场景为 1536 × 1024 WebP，随主题包离线分发。未删除旧素材，也未替换用户原来选择的背景。背景浓度上限由 45% 扩展到 100%，已有保存值保持不变；截图中的草甸是明确选择的可选场景。

Web 主题包为 1.1.7。构建脚本从各平台自己的源码快照读取场景与插画清单，Android 保留其 1.1.5 和原有 5 个素材。本轮只读核实 Android 素材存在，未修改 Android 文件、未执行 Android 构建。

## 最终回归

以下命令在最终主题包重新构建后通过 **15/15**（10 个领域用例、5 个浏览器用例）：

```powershell
node --test --test-concurrency=2 web/tests/theme-appearance.test.mjs web/tests/theme-environment-browser.test.mjs web/tests/theme-appearance-browser.test.mjs web/tests/theme-style-split-browser.test.mjs web/tests/theme-upgrade-browser.test.mjs web/tests/visual-theme-feedback-browser.test.mjs
```

覆盖整站主题、编辑器预览/取消/保存、旧 1.1.3 包自动升级且不重写偏好、基础配色与扩展风格独立、头像页及报告页热力图配色传播。浏览器使用全新隔离配置和实际应用源码，未访问用户浏览器数据。
