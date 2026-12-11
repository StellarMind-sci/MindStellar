# 注释 6、7：浏览器安装弹窗验收

2026-11-23。范围：安装弹窗、相关样式和测试，未构建共享包或发布。

6：Chrome/Edge 选择同步切换官方商店链接、管理页地址、示意图与桌面启动按钮。未上架明确标为商店首页，保留原测试ZIP与连接状态。网页实际复制对应管理地址；复制拒绝则选中文本并给出手动恢复。桌面调用既有install({browser})，失败保留复制路径，请求时禁用切换。

7：三步图文默认展开：下载解压、开启开发者模式、加载含manifest.json的文件夹。使用带可访问名称的SVG操作示意图，不冒充实拍。桌面横排，窄屏纵排，无横向溢出，沿用主题变量。

官方入口已核对：Chrome https://chromewebstore.google.com/category/extensions；Edge https://microsoftedge.microsoft.com/addons/Microsoft-Edge-Extensions-Home。当前没有知星Browser自己的商店详情页。

验证：python web/tests/browser-install-guide.qa.py。Chrome for Testing159.0.8154.6、Edge157.0.4341.60均通过。覆盖默认图示、商店按钮目标请求、真实系统剪贴板、ZIP字节SHA一致、复制拒绝时文本选择、桌面所选参数/失败回退、连接状态、关闭清理、明暗和390px窄屏。

测试对商店请求捕获后主动阻断网络，不声称完成商店页面加载或安装。桌面桥接在UI测试使用记录参数的替身，未启动真实桌面客户端。node --test web/tests/flow-extension-install.test.mjs另有2/2通过，验证固定浏览器路径、管理URL及本机端点鉴权。

截图位于tmp/browser-install-guide/chrome和edge目录，各含web-chrome-light.png、web-chrome-dark.png、web-edge-narrow.png、desktop-edge-fallback.png。

web/tests/browser-directory-market.qa.py已同步新字段与图文步骤断言，等待主任务构建后运行集成验收。
