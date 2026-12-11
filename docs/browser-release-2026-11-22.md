# 全国目录、插件市场与知星 Browser 2.0.3 正式站验收

2026-11-22 11:30:47（东京）已发布至 https://mindstellar.pages.dev/ 。Cloudflare Pages 生产部署 `9f490f64-2af3-49d8-9a30-d37a58f5d2f0` 状态 success。[部署回执](qa/2026-11-22-browser-release/deployment.json)。从前次正式包起只覆盖本次所需资源，394 个文件保持原字节，未删除文件。本次未发布桌面或 Android 客户端。

1. 从正式网址打开教务导入，默认全国总数 3196；输入「清华」后选择清华大学（4111010003）。Chrome 159、Edge 157 都实际收到正式 Supabase 返回的 HTTP 206（首批）及 200（筛选），不是本地快照。2737 条入口、2361 所有登录地址、186 所有教务部门官网、71 所有官方导航证实的登录入口、174 所共 232 个网址在目录采集时实测 HTTP 可达，1984 条不确定来源待核验。目录标注实测课表为 0，不把用户的安徽师大使用记录外推至其他学校。[目录来源和重建](university-directory.md) · [正式站学校选择](qa/2026-11-22-browser-release/directory.png)。
2. 正式站「设置 → 插件市场」与「时间表 → 导入 → 教务导入」均可唤起同一安装对话框。在 Chrome 和 Edge 临时配置中实际加载 2.0.3 压缩包解压的扩展后，两处都显示已连接；另一个未装扩展的 Edge 配置下载后仍显示尚未确认。两浏览器指引和下载 ZIP 内容一致，SHA-256 `3fa1ce53df14c36e0d79cfbe0bf34381b41c503c37c59c310a66e0fdd64ab7f7`。[Chrome](qa/2026-11-22-browser-release/prod-chrome.json) · [Edge 未装](qa/2026-11-22-browser-release/prod-edge.json) · [Edge 已装](qa/2026-11-22-browser-release/prod-edge-connected.json)。商店未上架；[提交材料及待办](browser-store-submission.md)。
3. 与 2.0.2 包比较，只变更清单版本及弹窗 HTML/CSS/JS；课表读取、回传和心流模块未变。原生 Chrome 工具栏弹窗 420×508，无横纵滚动；另验 320px、深色、失败可下载及禁用教务。[弹窗截图](browser-store-assets/popup-light.png)。Chrome 和 Edge 都已使用脱敏安徽师大样本，在临时用户配置中从正式站打开教务、从扩展回传、进入预览、检查原课表未变，手动确认后刷新仍在（29 张课程卡）。此为真实浏览器与正式站间的回传测试，没有登录任何学校账号。[Edge 回传预览](qa/2026-11-22-browser-release/edge-preview.png)。

在仓库根目录、已装 Python Playwright 和 Chrome for Testing 的 Windows 环境复现：

```powershell
python web/tests/browser-directory-market.qa.py https://mindstellar.pages.dev/ --output tmp/recheck/chrome --extension
python web/tests/browser-directory-market.qa.py https://mindstellar.pages.dev/ --output tmp/recheck/edge --edge
python web/tests/browser-directory-market.qa.py https://mindstellar.pages.dev/ --output tmp/recheck/edge-connected --edge --extension
python web/tests/browser-production-return.qa.py
$env:EXTENSION_BROWSER='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
python web/tests/browser-production-return.qa.py
```
