# 设置与工作区：11 月 24 日验收

网页已于 2026-11-24 13:36:57（东京时间）发布到[原正式站](https://mindstellar.pages.dev/)。Cloudflare 回执：production / success，部署 ID `2ec4b0e8-7adb-48f2-9b4b-f01f33d86b8b`，[固定版本](https://2ec4b0e8.mindstellar.pages.dev/)。原正式站基线为 9f490f64-2af3-49d8-9a30-d37a58f5d2f0。基线 ZIP 上覆盖 27 个文件，386 个保持原字节，没有删除。最终 ZIP SHA-256：`8c16b5de21167c33e52da2c30dfa7415f2387042721dff3ad2595627ddfd206f`。独立重编译核对了网页工作区、导入运行包和主题插件。

| 标注 | 改动及验收 |
| --- | --- |
| 1 | 事务改为有标签的自适应表单。在 1131、720、390 宽度检查全部控件边界；结束早于开始不会写入，改正后可保存。[桌面表单](qa/settings-20261123/events-1131.png) |
| 2 | 整理用户身份摘要、昵称和头像操作，账号 ID 缩短显示，仍能复制完整值。[账号页](qa/settings-20261123/account-profile.png) |
| 3、4 | 个人资料和报告从同一份本机学习记录生成近一年热力图，日期、学习分钟、完成任务和活跃强度相同。覆盖修改后同步、空状态和窄屏。并非跨设备同步。[报告热力图](qa/settings-20261123/report-heatmap.png) |
| 5、8 | 自然风保留旧偏好，插画风为卡片加入原创山林矢量背景；主题命名独立于普通工具栏。真实 1.1.3 安装缓存升级 1.1.4 后无需卸载，选择仍在。[主题验收与截图](qa/settings-20261123/theme-comments-5-8.md) |
| 6、7 | Chrome、Edge 各有官方商店入口、自己的管理地址和默认展开的三步图文引导；网页内部地址不可直接打开时提供复制。没有把打开商店当作安装；实际扩展连接、ZIP 和目录查询在隔离包通过。[图文向导](qa/settings-20261123/install-guide.png) |
| 9 | 统一身份列表。邮箱更换需验证；解绑最后一种方式会被阻止；更换 GitHub 需另有已验证登录方式，并明确提示取消新授权后的结果。真实 SDK 调用路径使用隔离夹具验收，没有修改用户账号。[账号与安全验收](account-report-comments-2026-11-23.md) |
| 新增 1：权限 | 设置与设置搜索均可进入。区分系统授权与横幅/声音等应用偏好，提供麦克风状态和本地备份目录入口。Windows 提供系统通知和麦克风设置，Android 提供原生通知授权、设置及振动偏好。可从已安装插件进入对应权限；测试第三方插件时，关闭存储权限后读写均拒绝，重新授权仍可读取原数据。[窄屏权限页](qa/settings-20261123/permissions-390.png) |

Windows 的实际 Electron 窗口通过原生权限接口与权限页测试；没用测试替身冒充系统面板操作。Android 调试包与实体手机验收是两项独立结果。正式账号、用户手机、浏览器扩展和正式数据库均未因本次测试被修改。

在仓库根目录复现关键验收：

```powershell
node web/scripts/build-workspace.mjs
python web/tests/permissions-events.qa.py
node --test --test-name-pattern="imported thirdparty" web/tests/plugin-host-browser.test.mjs
node --test desktop/tests/native-window.test.mjs
node --test web/tests/ai-report-analysis.test.mjs
python web/tests/browser-directory-market.qa.py tmp/web-fixes-release-20261124 --output tmp/settings-release-check --extension
```

报告红笔随浅深主题切换，完整报告分析回归 13/13；账号/身份/热力图逻辑回归 50/50。安装向导浏览器测试与受限链接说明见[向导验收](browser-install-guide-acceptance.md)。

Android 15 隔离模拟器六项通过：从底部设置首页进入、四项偏好经 SQLite 写入后强制停止再打开仍保留、跳转 Android 系统通知设置、点系统授权弹窗后系统和应用均显示允许、打开麦克风应用设置、进入备份目录管理。[设备验收结果](qa/settings-20261123/android-results.json)。实体手机未接入，未执行真机操作。截图与行为实测后，仅将同一麦克风管理按钮的错误信息图标换成设置图标，重建交付包。

Windows 原生回归首次完整通过（38 秒）。最终一轮在 Android 模拟器同时运行时，权限断言通过，但后续知识库子窗口测试超过 120 秒；该轮未计为全套通过。Android 最终调试包 SHA-256：711bdeec74a11d2fa70e684255162057da87cb08cd75faae5b3423a3aaed8b11。

上线后从正式域名重读本次改动的 27 个文件，字节校验全部一致。Chrome 在三个宽度验证事务表单、权限偏好保存重开、插件权限跳转及报告热力图；Edge 已验证两个安装向导入口与实际连接、下载包一致以及 3196 所云目录搜索。两项浏览器脚本均退出 0。验收使用临时配置，没有在真实账号上执行解绑。[资源核验](qa/settings-20261123/production-resources.json) · [Edge 结果](qa/settings-20261123/production-edge.json) · [线上权限页](qa/settings-20261123/production-permissions-390.png) · [线上热力图](qa/settings-20261123/production-report.png)。
