# 知星 MindStellar

知星是一款学习管理软件，可用于管理任务和课表、记录专注学习、整理知识库，并通过 AI 顾问辅助学习。

## 在本机运行网页版

安装 Node.js 和 npm 后，在仓库根目录运行：

```sh
npm ci --prefix web
npm run start --prefix web
```

浏览器会打开 [本机知星工作区](http://127.0.0.1:18765/)。Windows 用户也可以在安装依赖后双击 [打开知星网页版.cmd](web/打开知星网页版.cmd)。

## 源码导航

| 目录 | 内容 |
| --- | --- |
| [web](web/README.md) | 网页工作区、本机服务和 Web 测试 |
| [web/academic-bridge](web/academic-bridge/README.md) | 读取教务课表的浏览器扩展 |
| [desktop](desktop/) | Windows 桌面端的 Electron 入口、打包脚本和测试 |
| [mobile](mobile/README.md) | 移动端工程、Android 构建及运行说明 |
| [docs](docs/) | 功能设计、验收记录和维护文档 |

网页版的日常开发入口位于 [web/知星MindStellar-v1.0.html](web/知星MindStellar-v1.0.html)。根目录的 `知星MindStellar-v2-streak.html` 保留了早期版本。

## 开发验证

在仓库根目录运行以下命令可构建网页资源并执行 Web 测试：

```sh
npm run build --prefix web
npm test --prefix web
```
