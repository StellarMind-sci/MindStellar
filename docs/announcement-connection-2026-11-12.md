# 公告后台接通记录

2026-11-12，用户明确授权开放 Sites 公告站点并接通知星。

- 后台：https://mindstellar-announcement-admin.xyf15055433729.chatgpt.site
- 公告源：https://mindstellar-announcement-admin.xyf15055433729.chatgpt.site/api/announcements
- 网站允许公开访问；管理接口继续校验 ChatGPT 身份与管理员白名单。匿名管理请求实测返回 401。
- 第一条公告已写入 R2，状态为已发布，原 ID `mindstellar-v1-launch` 保留。迁移只执行一次，不覆盖后续修改，不会将已撤回的公告重新发布。原公告没有发布日期，后台显示的时间是迁入时间。
- 当前客户端 `web/assets/product-services.json` 已指向线上公告源。原内置副本仍作为启动/联网失败时的兼容内容保留，联网成功后由服务端列表替换；它不再是在线公告的管理来源。

## 验证

- 后台领域与迁移测试 8/8 通过，类型检查与生产构建通过，Sites 版本 2 部署成功。
- 公告接口匿名读取 HTTP 200，CORS 允许客户端跨域读取；重复读取只返回一条首发公告。
- 客户端原有交互测试 2/2 通过。
- 真实浏览器端到端：新的独立知星服务与浏览器，从线上接口取得 HTTP 200，显示“知星 MindStellar 第一代版本发布”，展开后保存已读 ID。没有模拟线上公告返回内容。
- 实际连通测试脚本与记录暂存于 `tmp/announcement-live-smoke.mjs`、`tmp/announcement-live-smoke.json`，截图为 `tmp/announcement-live-smoke.png`。

## 全平台测试边界

| 目标 | 当前状态 |
| --- | --- |
| 网页源码客户端 | 真实线上公告读取、显示、已读保存通过 |
| Windows | 打包脚本复制相同 web/assets 配置；尚未重新制作并安装新包验证 |
| Android | 当前移动端是较早页面副本，尚无本次公告中心；需先移植对应功能再构建并真机验证 |
| 已安装的旧客户端 | 需更新包含新公告地址的客户端版本，不能自动改变已经分发的旧文件 |
| macOS / Linux / iOS | 本次未构建或验证 |

接通公告不要求部署公开网页版。任何客户端只要能通过 HTTPS 访问公告源就可以接收。当前行为是启动联网、恢复联网、手动检查时读取；不是应用关闭时的系统推送。
