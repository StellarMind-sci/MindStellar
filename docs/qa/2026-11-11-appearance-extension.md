# 2026-11-11 基础外观与主题扩展模块验收

## 需求对应

| 原位置 | 实现结果 | 实际验证 |
|---|---|---|
| 正文 2.二：新增基础配色与明暗模式 | 六组基础配色：青苔与暖纸、晴空、墨与纸、陶土晨光、潮汐蓝、雾粉玫瑰；系统、浅色、深色仍独立选择 | 基础外观测试覆盖全部预设及任意背景/强调色的正文、弱化文字、按钮对比度 |
| 正文 2.二：衬线默认，保留已选字体 | 新用户及缺失 `theme.font` 的旧配置默认衬线；已有 system/sans/serif/local 选择保留 | 迁移测试分别检查缺失字体与显式 sans；浏览器确认新默认 |
| 正文 2.二：高对比与可调护眼 | 高对比优先，护眼禁用并清除冲突选中；护眼强度 0–100 可保存；操作动效开关常驻 | 浏览器调整 15/90 强度实测 CSS 配色不同、保存值一致；高对比停用背景/透明度/配色/边框编辑 |
| 正文 2.三：可独立安装的主题外观扩展 | `plugin-theme-entry.mjs` 的 `activate` 返回 `ready/open/renderSettings/dispose`；配置、字体与媒体独立保存 | 模块停用恢复基础配色、移除样式/背景/监听；再次激活和刷新恢复背景素材 |
| 正文 2.三：五类风格及独立选择 | 默认、新拟物、杂志编辑、新粗野主义、自然插画；配色、字体、素材独立于风格 | 选择编辑风、山湖配色、无衬线及字号后基础配置不变；五风格真实渲染截图 |
| 正文 2.三：渐进编辑、预览、取消、保存、重置 | 常用选项直接呈现；配色、圆角、边框、阴影、留白、背景 XY/浓度/遮罩/模糊、面板不透明度、动效强度/周期收在“微调”；字号 10–30 或跟随基础 | 实测边框宽度、透明度、背景坐标与遮罩 CSS；保存、关闭取消、存储失败与跨窗口冲突恢复 |
| 正文 2.三：静态与持续动态背景 | 用户三张参考图离线保存；支持 PNG/JPG/WebP/GIF/MP4/WebM 导入；原媒体与静态首帧持久保存 | 真实 GIF 上传、真实 canvas→WebM 文件上传与 IndexedDB 重开；损坏/不支持/超限文件校验 |
| 正文 2.三：默认关闭、独立暂停与强度 | 动态默认关闭；暂停/继续不丢背景和动态开关；强度改变实际漂移幅度，周期单独控制 | 实测两强度的背景变换矩阵不同；暂停/继续；减少动态/页面隐藏时停止；视频 `paused` 状态检查 |
| 正文 2.一/2.三：动效与窄屏 | 弹窗可中断缩放淡入淡出；减少动态直接切换；保存/关闭/导入/重置采用 SVG 语义图标 | 连续关闭/打开仍只有一个弹窗且恢复正确；390px、30px 字号下无水平溢出，过渡过程不越过视口 |

## 验证命令

```powershell
node --test web/tests/theme-appearance.test.mjs web/tests/appearance-settings.test.mjs web/tests/theme-appearance-browser.test.mjs
```

结果：17 个测试通过、0 失败。浏览器测试使用真实 Chrome、IndexedDB、媒体解码、视频播放和计算后样式。

截图已检查：`tmp/nov11-appearance/theme-desktop.png`、`theme-narrow.png`、`style-default.png`、`style-soft.png`、`style-editorial.png`、`style-brutalist.png`、`style-nature.png`。

## 集成接口与范围

- 主壳 `MindStellarAppearance.getApplied()` 返回含扩展预览的当前外观；`getExtension()` 返回扩展配置或 `null`。`mindstellar:appearance-applied` 通知跨入口同步。
- 包内参考图可使用 `files['assets/themes/forest.png']` 等 data URL 文本；缺少包素材时回退主壳同路径资源。
- 正式插件市场安装/卸载、全站组件动效以及知识库 iframe 传播由主任务集成验证；本记录未把直接调用 `dispose/activate` 等同于插件市场完整验收。
