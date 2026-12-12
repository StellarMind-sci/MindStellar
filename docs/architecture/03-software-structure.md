# 知星｜软件结构

## 一、前端与客户端（主要源码）

```text
web/
├── 知星MindStellar-v1.0.html        Web 主页面、导航、主状态
├── knowledge-base.html              独立知识库页面
├── account-portal.html              账号入口
├── modules/
│   ├── workspace-navigation.mjs     工作区导航
│   ├── study-timer-domain.mjs       计时规则
│   ├── study-record-core.mjs        学习记录结算
│   ├── study-record-sync.mjs        学习记录同步格式
│   ├── report-experience.mjs        学习报告
│   ├── academic-sync.mjs            课表导入差异、手改保护
│   └── knowledge-workspace.mjs      知识库工作区
├── academic-bridge/                 学校定义、教务页面采集
├── browser-extension/               侧栏、网页摘录、教务授权
└── flow-extension/                  独立的心流连接扩展

desktop/
├── main.mjs                         Electron 主进程；加载 Web 页面
├── preload.cjs                      页面与主进程的桥接
└── modules/                         IPC 校验、凭据、本机服务

mobile/
├── src/
│   ├── index.html                   移动主页面
│   ├── modules/                     移动端业务模块（独立快照）
│   ├── native-bridge.mjs            原生能力桥
│   ├── sqlite-repository.mjs        SQLite 事务与保存
│   └── backup-service.mjs           每日备份、导入、导出
└── android/                         Android 原生工程
```

## 二、后端与云服务

```text
web/server/                          本机 Web 服务，不随静态站点部署
├── main.mjs                         服务启动
├── local-directory-host.mjs         本机目录
└── flow-component-service.mjs       心流监测组件

supabase/                            学习账号与云数据
├── functions/account-service/       账号服务函数
├── account-schema.sql               账号资料表
└── migrations/                      数据库变更、同步规则、访问策略

announcement-admin/                  独立公告后台
├── app/
│   ├── page.tsx                     管理页面
│   └── api/
│       ├── admin/route.ts           管理员读写
│       └── announcements/route.ts   公开读取
└── lib/publishing.mjs               草稿、发布、撤回规则
```

## 三、构建与分发

| 交付端 | 源码入口 | 生成产物 |
|---|---|---|
| Web | 主 HTML + `web/modules/` | `web/scripts/learning-workspace-runtime.js` → `tmp/sites-public/dist/` |
| 浏览器侧栏 | Web 工作区 + 扩展源码 | `web/browser-extension/workspace/` → `web/downloads/mindstellar-browser-*.zip` |
| Windows | Web 页面 + `desktop/` | `desktop/dist/` |
| Android | `mobile/src/` + 原生工程 | `mobile/www/` → APK |

## 四、问题备注

| 位置 | 现状 | 建议 |
|---|---|---|
| Web 导航 | 主 HTML 先定义再替换 `switchPage` | 保留一个入口，页面自己负责刷新 |
| Web / Android | 177 个同名模块；同名不等于同一实现 | 标记共享、平台适配、平台独有 |
| 云同步 | 不同日期的评分共用一个 `dayRecords` 键 | 按日期合并，兼容旧记录 |
| 安卓保存 | 网页镜像写满会挡住 SQLite 保存 | 先提交主库，镜像失败单独处理 |
| 安卓备份 | 保存快照可能清掉 `lastBackupDate` | 备份标记独立于业务快照 |
