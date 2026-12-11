# 技能树成长图改版验收（2026-11-02）

## 对应用户要求
| 要求 | 实现结果 | 验证 |
| --- | --- | --- |
| 原批注 1：“模板”改为“技能树”，可选进入各种树图 | 图册提供独立树、主题分支、学习路线；课程方案单独进入“创建技能树”。支持新建/切换，原树不再被迫归档。 | 浏览器图册切换；两套 OSSU / CS 自学指南方案创建、追加、备份恢复。 |
| 原批注 2：游戏成长树 + 工作流编排 | 浏览为徽章、进度环、锁定虚线、分支汇合和路径高亮；编排展开卡片及连接端口，支持拖动、方向键移动、连线与环路拦截；小地图、分支总览及窄屏详情。 | 桌面/窄屏、深浅主题、150% 字号实际截图；原学习/资料/顾问交互回归。 |
| 本轮补充：点击自动校准线路图 | “自动整理”按前置层级对齐当前图，整理连接路线；一次事务保存、可撤销本次整理，版本变化时禁止过期撤销。 | 先手动移动再整理、撤销、刷新重开；保存失败不改变原图；拖动期间并发更新取消旧拖动。 |

## 数据与行为边界
- 主题分支和路线图引用原能力 ID，进度、学习记录和资料关联共享；模板新建独立树不按同名合并。
- 旧节点坐标保留，新图初次显示采用布局投影。用户操作后按树/分支/路线保存布局，互不覆盖。
- 整理不改节点内容、前置、投入、阶段、SP 或奖励。归档保留历史和标识。
- 表单创建的显式坐标会进入当前视图；独立审查发现的问题已通过 RED → GREEN 测试修复。
- 数据更新时取消尚未提交的拖动，防止旧坐标覆盖最新位置。

## 最终验证
- 全部技能树非浏览器/非原生测试：**110 / 110 通过**。日志：all-unit.txt。
- 成长改版、旧技能交互、两套课程方案、学习宿主、知识库、顾问浏览器回归：**21 / 21 通过**。日志：browser-acceptance.txt。
- 网页运行包构建通过；移动端对应源文件及运行包同步，Vite 构建通过。日志：mobile-build.txt。构建仍提示大 chunk，不影响本轮构建成功；未生成 Android APK。
- 正式本机服务 18765 已读取新版模块，在独立浏览器上下文使用合成数据检查实际渲染；未用示例数据覆盖用户存储。
- 仅本轮相关模块、对应移动端文件、测试、构建产物与设计验收文件；未提交或发布 Git 变更。

## 截图
- [正式成长树（合成数据）](final-growth-tree.png)
- [树图册](final-gallery.png)
- [正式编排与自动整理](final-editor.png)
- [窄屏深色大字号](narrow-dark-large-graph.png)
- [窄屏浅色](narrow-light-graph.png)

## 验证命令
```powershell
$skillTests = Get-ChildItem web/tests/skill-tree*.test.mjs |
  Where-Object { $_.Name -notmatch 'browser|native' } |
  ForEach-Object FullName
node --test @skillTests
# web 目录
npm run build:workspace
node --test --test-concurrency=2 tests/skill-tree-growth-browser.test.mjs tests/skill-tree-ui-browser.test.mjs tests/skill-tree-curriculum-browser.test.mjs tests/skill-tree-host-browser.test.mjs tests/skill-tree-knowledge-browser.test.mjs tests/skill-tree-advisor-browser.test.mjs
# mobile 目录
npm run build
```


## 2026-11-02 补充批注 1：连线与批准草图一致
- 将直角折线路由替换为三次贝塞尔曲线，分叉/汇合使用垂直切线自然衔接。
- 浏览模式按徽章与文字视觉范围避让，编排模式按完整卡片避让；未完成路径改为柔和的主题混合色。
- 拖动节点时关联曲线实时跟随；保留原布局、前置、成长数据和自动整理/撤销语义。
- 验证先 RED（旧直角线）再 GREEN；最终成长图、课程及旧编辑回归 **14/14 通过**，包含真实 SVG 几何、保存重开、并发拖动、窄屏/深浅主题/大字号。
- 另外实际鼠标拖动确认 lineFollowsDrag=true，曲线保持 cubic。移动端已同步，构建通过。
- [修正后浏览图](curves-browse.png) · [修正后编排图](curves-editor.png) · [1154 宽课程图](curves-curriculum-1154.png)

