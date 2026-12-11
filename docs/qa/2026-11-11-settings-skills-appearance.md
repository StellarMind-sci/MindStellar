# 2026-11-11 设置、技能任务与主题外观验收

本记录对应本轮正文 1–4 和浏览器注释 1–6。使用现有工作区与数据结构；未提交、推送或发布。测试浏览器和磁盘操作均使用隔离测试资料。

## 原编号对应

| 原编号 | 实现结果 | 验证位置 |
|---|---|---|
| 正文 1.1 | 知识库与技能树设置使用一致的设置行；复选框、标签和打开按钮对应，窄屏允许整组换行 | settings-module-integration-browser：实际主壳桌面和 390px 深色大字号 |
| 正文 1.2 | 两个设置入口共用知识库管理器。搜索、导入、行内菜单、选中后的批量操作；存储、授权和备份默认折叠。库内分类、移动磁盘文件、移出条目分开；删除原文件单独确认 | knowledge-management / knowledge-management-browser：真实临时目录中的导入、分类、重命名、移动、移出、恢复、备份、部分失败；settings-module-integration-browser：两个真实入口及刷新持久化 |
| 正文 1.3 | 当前树、创建、切换、重命名、归档及恢复；保留 SP 折算与阶段上限参数 | skill-tree-workspace-1111-browser：创建、切树、改名、归档和参数保存 |
| 正文 1.4 | 两个模块设置与 AI 权限页共用同一 config；区分全局、模块读取、修改建议、自主执行与确认。取消能力同时取消自主授权，实际工具调用和历史上下文按权限过滤 | settings-module-integration-browser：两个模块分别双向同步；advisor-module-policy、ai-advisor-service、knowledge-main-advisor、后台权限测试 |
| 正文 1.5 | 默认折叠「技能树说明」；五步 SVG 图串起选择能力、关联记录、推进阶段、满足前置、解锁能力；SP 图按当前参数计算 | skill-tree-workspace-1111-browser：展开与参数更新；20 分钟/SP、40% 时，600 分钟阶段上限为 12 SP/240 分钟 |
| 正文 2.一 | 统一交互节奏、可见焦点、按压、禁用/忙碌反馈与 SVG。常用主壳弹窗、技能树、知识管理、主题编辑器、提醒、插件市场支持过渡；导航抽屉、折叠、标签和页面切换使用共享动效；任务、文件和插件列表采用按 ID 的位移/新增动画，未变列表不重复入场 | interaction-runtime-browser：首次加载无弹窗闪现、Tab 焦点约束、Escape、关闭恢复焦点、连续打开关闭、列表不重复入场、减少动态；各组件浏览器回归 |
| 正文 2.二 | 六套基础配色与明暗模式；缺失字体默认内置衬线，保留显式字体；高对比、护眼强度和操作动效属于主程序 | appearance-settings / theme-appearance / theme-appearance-browser：迁移、对比度、互斥状态、护眼强度及持久化 |
| 正文 2.三：市场 | 新官方「主题外观扩展」，有「官方」「主题外观」标签，可安装、启用、停用、卸载。停用回退基础外观，保留配置和媒体供重装 | theme-plugin-host-browser：通过真实市场完成下载、停用/启用、卸载/重装、刷新并从 IndexedDB 恢复 |
| 正文 2.三：编辑 | 默认、新拟物、杂志编辑、新粗野主义、自然插画五种风格；配色、字体、字号、素材独立；留白、圆角、边框、阴影、背景位置/遮罩、透明度、动效强度等可预览、取消、保存、重置 | theme-appearance-browser：计算样式验证、保存失败、跨窗口冲突、30px 字号与 390px 布局 |
| 正文 2.三：素材与动态 | 三张参考图随包离线提供，支持用户图片、GIF 与视频；原媒体和静态首帧持久化。持续动态默认关闭，有暂停与强度控制；减少动态、页面隐藏和高对比时停止/覆盖冲突效果 | theme-appearance-browser：真实 GIF/WebM 导入、损坏文件拒绝、视频暂停状态、漂移幅度；自然静态背景的动态是整体缓慢漂移，不声称局部树叶独立摆动 |
| 正文 2.三：跨页面 | 知识库内页同步主壳的扩展预览、保存与停用，以及字体、字号、高对比、护眼与动效；独立打开仍保留基础设置 | knowledge-appearance-propagation-browser：实际 iframe、父级监听解绑、独立页面和 390px |
| 正文 3.1 | 选树弹窗只显示树、完成进度与当前状态；“按主题”“按路线”入口置于树内。旧模板生成的按需路线通过投影归入主题，保留推荐、方向和用户路线 | skill-tree-navigation-1111 及浏览器测试：旧导入批次、同名用户路线保留、已选旧路线转主题；不删除存储数据，来源不确定或已编辑的路线继续保留 |
| 正文 3.2 | GitHub 搜索“添加到”默认当前树；目标切换同步写入、去重和已添加状态，失效目标要求重选；成功显示具体树名和查看入口 | skill-tree-workspace-1111-browser，GitHub 返回使用测试响应，未访问用户 GitHub 账户 |
| 正文 3.3 | 技能树内部和全局搜索切换至所属树，解除冲突筛选后居中高亮；重绘保留视角。归档树/主题的节点不再进入全局索引，旧结果点击时重新校验 | skill-tree-workspace-1111-browser、global-search-integration-browser：实际宿主居中坐标及重绘保持；global-search-adapters：归档边界 |
| 注释 1 | 重要事件弹窗改为标签明确的响应式布局，使用保存/关闭/删除/提醒 SVG | settings-module-integration-browser：添加、保存、重开、390px；重要事件既有浏览器回归 |
| 注释 2 | 技能图按实际页面顶部计算可用高度，详情独立滚动，消除底部空白截断 | skill-tree-workspace-1111-browser：画布高度、工作区与详情底部边界；桌面/窄屏截图 |
| 注释 3 | “开始学习”只切换学习钟并预选节点；当前已有专注时保留原会话 | skill-tree-task-modal-1111-browser、skill-tree-host：计时未启动，可由用户手动开始 |
| 注释 4 | 节点加入学习任务并自动写入 skillNodes，重复点击不新建重复未完成任务，并给出成功提醒 | skill-tree-workspace-1111-browser、skill-tree-workspace-actions |
| 注释 5 | 节点可关联/解除既有任务，任务修改后节点详情同步 | skill-tree-workspace-1111-browser：关联已有任务、保留其他关联、主壳改名/删除同步 |
| 注释 6 | 任务弹窗使用选树 + 线路图 + 搜索定位；节点选中显示绿色 SVG 勾选，跨树选择保留 | skill-tree-task-modal-1111-browser：真实任务保存重开；workspace 浏览器：搜索、勾选/取消与跨树关联 |

## 验证批次

- 综合浏览器批次：54 项中 53 项一次通过；另 1 项是旧测试仍要求 emoji 和旧长文案。已改为断言 SVG 与必要费用含义，定向复验 1/1 通过。日志：tmp/nov11-final-integrated.log、tmp/nov11-icon-regression.log。
- 真实设置双向同步：两个模块的权限分别在模块设置和 AI 权限页修改后互相反映，2/2 通过。日志：tmp/nov11-permissions-final.log。
- 工具权限、知识库、插件存储/生命周期与桌面包读取：76/76 通过。日志：tmp/nov11-final-domain.log。
- 服务路由、主题模型、文件管理与生命周期边界：60/60 通过。日志：tmp/nov11-boundary-final.log。
- 外观模块：17/17；知识管理既有相关回归：40/40；技能既有相关回归：59/59。细分说明见对应模块验收记录；这些批次有交集，不相加为总测试数。
- 网页主壳与官方插件构建通过。移动端源码、165 个模块及 11 个脚本已同步，Vite 构建通过，模块同步测试 3/3 通过。构建保留大于 500 kB 的 chunk 提示；本轮未构建新的 APK，也未做 Android 真机验收。

- 最终补充批次 11/11 通过：旧技能路线投影、成功反馈、正式任务弹窗、两个模块设置、主题扩展与其他官方插件完整生命周期、知识库外观传播。日志：tmp/nov11-final-supplement.log。
- 权限撤销补充：先复现旧技能 pluginData 在关闭节点读取后仍进入摘要的问题，再补读取门控；包括默认会话历史、后台投影、重新规范化不恢复被拒能力的回归，127/127 通过。日志：tmp/nov11-background-final.log。
- 最终技能窄屏设置改为标签与控件上下排列，避免长树名选择器被挤窄；其余功能保持同一实现。布局与保存联动 2/2 通过，已重新检查截图。日志：tmp/nov11-layout-final.log。
- 全局搜索补充：适配真实插件安装后再写入测试样本；修复归档父树/主题的节点仍被索引。适配器 8/8 通过，真实主壳搜索、跳转、居中高亮及重绘位置保持 1/1 通过。日志：tmp/nov11-global-search-final.log。一次自动审批服务 Bad Request 后，相同隔离测试请求重试成功，没有绕过审批。

## 渲染证据

已实际查看桌面、390px、深色/大字号、高对比与五类风格截图，包括：

- docs/qa/settings-knowledge-desktop-1111.png、settings-knowledge-narrow-1111.png
- docs/qa/settings-skills-desktop-1111.png、settings-skills-narrow-1111.png
- docs/qa/important-dates-narrow-1111.png
- docs/qa/theme-plugin-desktop-1111.png、theme-plugin-contrast-narrow-1111.png
- web/test-results/skills-1111-guide-desktop.png、skills-1111-guide-narrow.png
- web/test-results/skills-1111-picker-desktop.png、skills-1111-picker-narrow.png
- web/test-results/skills-1111-tree-desktop.png、skills-1111-tree-narrow.png
- web/test-results/skills-1111-navigation-desktop.png、skills-1111-navigation-narrow.png
- web/test-results/knowledge-management-desktop.png、knowledge-management-dark-narrow.png
- web/test-results/knowledge-appearance-hosted.png、knowledge-appearance-hosted-narrow.png
- tmp/nov11-appearance/style-default.png、style-soft.png、style-editorial.png、style-brutalist.png、style-nature.png

## 当前产物

本机预览为 http://127.0.0.1:18765/。服务器已重启以载入新插件下载路由，主题扩展包请求实测 HTTP 200。刷新主页面可载入最新主壳；官方旧版本包在启用时校验并更新，用户学习数据与外观素材保留。

补充记录：[知识库管理](2026-11-11-knowledge-management.md)、[基础外观与扩展](2026-11-11-appearance-extension.md)。
