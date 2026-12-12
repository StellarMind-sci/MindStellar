# 知星网页端第一期公开发布

- 地址：https://mindstellar.xyf15055433729.chatgpt.site
- Sites 项目：`appgprj_6af68d4c203c8191b3b314450b10f879`；版本 1；部署 succeeded；访问 public。
- 发布提交：`887126a1dbd9aab4e11795117743cdcd82ffd5cd`，属于 Sites 专用源码仓库。

## 请求与验收

|要求|实现|验证|
|---|---|---|
|使用 Sites 开放网页端|独立公开站点，沿用知星页面|线上 HTTPS 首页、学习钟正常加载|
|必要网页适配|增加根入口、浏览器资源白名单、修正发布页无效 IPv6 CSP 源|1440px 桌面和 390px 窄屏检查，无横向溢出|
|供他人使用|各访客使用自己的浏览器存储，不发布个人备份或本机服务|知识库包线上 HTTP 200；server/main.mjs 和个人备份路径均为 404；本地发布包笔记保存刷新后保留|

## 使用边界

数据保存在当前浏览器 localStorage / IndexedDB，没有云端同步。清除站点数据可能删除记录；迁移设备、浏览器或本机旧记录时，使用数据管理导出和导入。

AI 使用访客自己的 API Key，仅当前会话持有，受服务商 CORS/HTTPS 限制；未验证真实付费推理。ChatGPT 套餐登录、Windows 安全凭据持久化、本机网页搜索和在线文档下载、系统级后台功能不属于此次静态部署。目录访问须浏览器支持并由本人授权。

线上 GitHub releases API 在检查时返回 403，版本信息可能暂不可用；核心学习页面正常。本次未覆盖全部业务、浏览器、主题和字号，不将冒烟检查视作全功能验收。

## 后续构建发布

1. 仓库根目录运行 `npm run build --prefix web`。
2. 运行 `node web/scripts/build-public-site.mjs`，生成 `tmp/sites-public/dist`；仅清理经过路径校验的生成目录。
3. `web/sites-hosting.json` 保存站点身份，构建时复制到发布目录 `.openai/hosting.json`。复用同一项目，不重复创建站点。
4. 在发布目录使用 Sites `site-workflow.mjs` 推送、打包，然后保存版本并部署。只发布该目录，不上传整个工作仓库。
5. 本次 Windows 官方打包 helper 失败；使用 Python tarfile 将已推送的 dist 及清单（归档路径 `dist/.openai/hosting.json`）打包并校验，Sites 确认保存了对应提交。

发布包排除 server、tests、node_modules、个人备份、管理员后台和本机凭据。主项目已有大量未提交改动，本次未提交或推送主项目。

## 验证证据

- 完整 Web 构建成功。
- `node --test web/tests/study-timer.test.mjs web/tests/data-management.test.mjs web/tests/ai-advisor-domain.test.mjs web/tests/local-directory.test.mjs`：88 通过，0 失败。首次沙箱运行被 CIM 查询权限阻断，沙箱外重跑通过。
- 日志：`tmp/public-site-tests.log`。
- 截图：`tmp/public-site-desktop.png`、`tmp/public-site-narrow.png`。
- 本地发布包：计时启动/暂停、知识库插件安装打开、笔记编辑保存并刷新后读取通过。
- 线上 HTTPS：运行时 ready、学习钟 30:00、插件 HTTP 200、受限文件 HTTP 404。
