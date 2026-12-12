# 知星统一品牌

2026-11-11 用户指定统一 Logo：web/assets/brand/mindstellar-logo.png。网页、桌面、移动及未来平台均沿用。保持比例和构形，不重新生成替代。SHA256：1288F9831AB6A136671E0E5B7D041A3E983F222D2B368ADE86AB7A5ADFED4362。

# 产品中心服务

配置 web/assets/product-services.json：announcementsUrl 是同源 assets 路径或 HTTPS JSON 地址；feedbackUrl 是 HTTPS POST 地址。公告已接通在线后台，当前地址以该配置为准，见 [公告接通记录](announcement-connection-2026-11-12.md)。反馈邮件接口尚未部署，仍使用明确标注的 mailto 备用入口，需要用户手动添加附件并发送。

公告格式：{"announcements":[{"id":"稳定唯一标识","title":"标题","body":"纯文本正文","important":true,"url":"https://..."}]}。内容变更使用新 id。关闭横幅不标记已读，展开具体公告才标记已读。读取状态、关闭状态、快捷键保存在当前设备的 mindstellar.product-center.v1，并在标签页间同步。离线不显示重要公告横幅。在线版本检查使用 GitHub releases/latest，当前版本来自 PRODUCT.version（1.0.0）；发布时须与 web/package.json、desktop/package.json 同步。

反馈接口：multipart/form-data，字段 description、tags（JSON）、version、attachments（多个）。最多 5 文件，合计 10 MB。服务端必须重复校验、限流并固定投递至 xyf15055433729@163.com；凭据只放服务器，配置来源 CORS。确认接收后才返回 2xx 和 {"accepted":true}，前端据此显示感谢。未配置接口无法提供真正在线投递。

插件包可以提供 files/help.md（纯文本安全展示）；安装后加入帮助，卸载后移除。内置图示教程覆盖学习、时间安排、AI 模型配置与对话、技能树创建编排及任务关联、知识库。快捷键允许修改、清除、恢复；冲突禁止保存，输入框、录制按钮、弹窗及 IME 不触发全局动作。

# 2026-11-11 验收记录

| 用户编号 | 结果 | 验证 |
| --- | --- | --- |
| 注释 1 / Logo 记忆 | 原图进入品牌目录、侧栏、网页 favicon、桌面窗口图标；移动公共资源保留同一原图，已记录跨平台沿用规则 | 浏览器图片加载、双份 SHA256 一致；未打包桌面和移动安装包 |
| 注释 2 | 公告入口、绿色未读及内嵌感叹号、重要缓慢闪烁、下载标记、可关闭横幅、逐条已读、GitHub 稳定版本检查 | 浏览器公告/更新夹具，横幅关闭后刷新保留；服务实际 JSON 响应与 CSP 检查。无线上公告发布服务，默认公告表为空 |
| 注释 3 | 心流名单独立行、说明与入口对齐，窄屏换行 | 浏览器实际渲染及原入口保留 |
| 注释 4 | 图示帮助、按安装状态展示插件教程与 help.md、反馈标签/文字/附件/感谢、关于与分享 | 自定义插件安装卸载；反馈成功、失败及附件通过模拟接口验证。真实邮件服务未部署，当前只提供明确标注的邮件客户端备用入口，附件需手动添加；系统分享需设备支持 |
| 注释 5 | 设置搜索、分类及相关选项关键词、键盘选择、定位展开高亮 | 搜索快捷键并跳转；字号/字体/深色模式等定位到具体控件 |
| 正文 1 | 全局搜索、设置、帮助、公告、页面导航、开始暂停计时快捷键；可修改/清除/恢复，冲突检测 | 录制冲突、持久化、输入框避让；Ctrl/Command 显示 |

验证命令：
- node --test web/tests/product-center.test.mjs web/tests/settings-content-width-browser.test.mjs web/tests/workspace-navigation-feedback-browser.test.mjs
- node --test web/tests/ai-web-http-boundary.test.mjs
- node --test web/tests/ai-personal-transport.test.mjs
- node web/scripts/build-workspace.mjs

实际渲染图：tmp/product-center-desktop.png、tmp/product-center-narrow.png、tmp/product-help-about.png、tmp/product-center-dark.png。覆盖桌面、390px 窄屏、20px 根字号和深色模式。

运行中的旧本机服务需重新启动，才能载入新增 JSON 白名单与连接策略；浏览器刷新载入新前端。未提交、推送或发布。
