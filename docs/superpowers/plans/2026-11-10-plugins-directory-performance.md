# 插件市场、本地目录与前端整合 Implementation Plan

**Goal:** 完成本轮正文1–5、浏览器注释1及补充的插件搜索、分类标签和第三方插件导入。

**Architecture:** 沿用原生 JavaScript、esbuild、现有主题和事务状态。主壳保留计时结算、数据保存、导航，官方插件单独构建、下载、校验并保存到 IndexedDB；第三方插件在无同源权限的 iframe 中运行。本地目录使用统一文件适配器，浏览器 File System Access、Windows 原生选择器、Android SAF 接入同一保存协议。

**Tech Stack:** JavaScript ES modules, esbuild, IndexedDB, Node.js, Electron / Windows native shell, Capacitor Android.

## Global Constraints

- 保留当前用户数据、SP、学习关联、手工布局及工作区已有改动；无提交、推送或发布。
- 复用现有 SVG、配色及组件，提供中文错误、焦点、窄屏、深色和减少动态支持。
- 用户已请求直接实施；实现选择在现有架构内完成。本轮平台适配包含必要的 mobile 源码更新。
- 官方插件与第三方身份分离；用户导入的包不能自称“官方”或获得主页面权限。
- 恢复数据前校验、预览、确认；换目录必须完成写入校验后才保存新配置，旧目录不删除。

## 原编号与验收

| 原要求 | 实现位置 | 验证 |
|---|---|---|
| 正文1 / 注释1 | knowledge workspace / workspace navigation | 知识库树替换主侧栏，返回恢复主导航；编辑、文件树、窄屏抽屉正常 |
| 正文2 | plugin package store / marketplace / runtime / build | 下载真实代码、SHA-256、安装失败回滚、卸载包与运行资源、重装数据保留 |
| 补充插件市场 | marketplace UI / sandbox | 搜索名称与标签、官方共用标签、AI标签、第三方导入/运行/卸载、权限隔离 |
| 正文3 | local directory service / adapters / data management | 自动保存有界合并、最新状态重开、历史版本校验恢复、SP一致、写入中断/失效/迁移失败保留旧版本 |
| 正文4 | 本轮所有 UI | 实际渲染、键盘、390px、深色、大字号、减少动态 |
| 正文5 | startup entry / esbuild / shared events | 加载体积和请求基线、未安装插件不下载执行、重复启动不重复监听、独立读取并发 |

## Task A: 知识库侧栏

- [x] 改造父导航与知识库工作区连接，单一可操作文件树代替双层侧栏；保留返回与设置。
- [x] 实际浏览器验证文件选择、编辑保存、返回、主题、窄屏、键盘。

## Task B: 目录服务与平台

- [x] `web/modules/local-directory-service.mjs` 提供状态、自动合并、目录迁移、立即备份、恢复预览所需读取。
- [x] 不可变版本文件 + 回读摘要校验 + 独立 current/index 提交；扫描已验证历史以容忍中断和损坏。
- [x] 浏览器持久化目录 handle；Windows/Android 原生目录授权适配器。存储失败保留主状态并可重试。
- [x] `data-management.mjs` 接入目录UI，`mindstellar-state-changed` 调度保存，不监听秒级渲染。
- [x] 失败注入和干净存储恢复测试验证记录与SP、旧目录保留、最大等待、权限失效。

## Task C: 插件包与市场

- [x] `plugin-packages.mjs`：manifest校验、SHA-256、IDB包存储。文件格式为 JSON `.mindplugin`：`{manifest:{schemaVersion:1,id,name,version,description,tags,kind,entry},files:{path:text}}`。官方包接受目录内摘要固定的下载；导入仅接受 `kind:sandbox`，入口为HTML。
- [x] `plugin-marketplace.mjs`：`initializePluginMarketplace(api,{catalog,store,install,uninstall,open,importPackage})`，返回 `render(host)` / `dispose()`。搜索、分类、下载进度、错误、导入确认、卸载确认与SVG按钮。
- [x] `plugin-host.mjs`：官方包 activate/dispose、第三方 iframe 隔离、data-preserving uninstall；运行时失败可恢复。
- [x] esbuild独立输出AI顾问、技能树、知识库；主入口保留基础计时/结算并通过稳定facade调用延迟功能。
- [x] 用真实IDB及浏览器验证安装/刷新/卸载/重装、包损坏、存储失败、第三方逃逸隔离、搜索标签。

## Task D: 整合与性能

- [x] 主HTML插件入口转接市场；旧已安装状态通过下载迁移到包存储。
- [x] 仅注册一次主运行时；分离大库与插件，独立加载并行；清理卸载监听和定时器。
- [x] 构建Web与必要mobile资源；保存前后体积与启动请求/时序，检查实际页面而非源码断言。
- [x] 相关领域、服务、浏览器、宿主测试通过；独立复核风险；逐编号验收记录。

## Review Focus

- 日志计时和SP结算不能依赖可卸载的技能树UI包；未安装技能树仍可正常学习。
- 已安装插件迁移下载失败不得丢数据或显示虚假成功；卸载后刷新不得从旧状态重装。
- 导入manifest不能伪造官方身份、通过路径穿越访问宿主、通过postMessage越权。
- 写入中断或目录授权失效不能使最新有效历史备份不可恢复；恢复期间新修改需要冲突保护。
- 知识库侧栏搬迁后事件、SVG与iframe坐标不能断开；移动抽屉和返回保留未保存内容。
