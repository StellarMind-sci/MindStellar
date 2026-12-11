# 知星 MindStellar

知星是一款学习管理软件，支持任务、课表、专注、知识库和 AI 顾问。网页版与知星 Browser 侧栏使用同一套网页工作区源码。

## 复现当前网页版

本仓库收录了 2026 年 11 月 28 日上线的网页版本，配套知星 Browser 2.4.1。生产部署为 `dc752dd5-b44a-4b84-bbd6-429887200313`。[正式站](https://mindstellar.pages.dev/) · [固定部署](https://dc752dd5.mindstellar.pages.dev/)

在仓库根目录执行以下命令。本次复验使用 Node.js 22 和 npm。

```sh
npm ci --prefix web
npm run build:production --prefix web
```

产物位于 `tmp/sites-public/dist/`。构建会编译网页、打包五个官方插件和浏览器扩展，并按 SHA-256 核对完整的 490 个文件。生产站保留的两份旧版扩展下载包随发布输入归档。部分插件独立更新，重建使用它们当时的依赖版本。[构建入口](web/scripts/build-production.mjs) · [生产指纹清单](web/release-inputs/2.4.1/sha256.json)

本机静态预览可使用 Python 3 启动 HTTP 服务：

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory tmp/sites-public/dist
```

打开 [本机预览](http://127.0.0.1:8080/)。要体验侧栏，可将构建产物中的 `downloads/mindstellar-browser-2.4.1.zip` 解压，在 Chrome 或 Edge 扩展管理页选择「加载已解压的扩展程序」。账号授权回调和 Pages 响应头可在正式站核验。

## 源码导航

| 位置 | 内容 |
| --- | --- |
| [web/modules](web/modules/) | 学习工作区、账号、课表和官方插件源码 |
| [web/browser-extension](web/browser-extension/) | MV3 扩展、侧栏和网页操作 |
| [web/academic-bridge](web/academic-bridge/) | 教务页面采集与解析 |
| [web/scripts](web/scripts/) | 网页、插件、扩展及生产站构建 |
| [desktop](desktop/) · [mobile](mobile/) | 桌面和移动工程，各自独立发布 |

日常网页构建使用 `npm run build --prefix web`。复现以上生产部署使用 `build:production`。

