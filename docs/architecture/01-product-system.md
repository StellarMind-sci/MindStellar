# 知星｜产品与系统设计

> 个人学习工作区：安排任务与课表，记录专注时间，回看学习进度。

## 一、产品路线（按使用顺序，非发布排期）

| 环节 | 目标 | 功能 | 产出 |
|---|---|---|---|
| 计划 | 今天学什么 | 任务、课表、事务、提醒 | 任务清单、时间安排 |
| 执行 | 实际学了多久 | 学习钟、暂停、结束记录 | 学习时长、关联任务 |
| 复盘 | 下次怎么调整 | 学习报告、每日评分、技能树 | 进度统计、能力进展 |

**学习闭环：** 安排任务 → 开始专注 → 记录学习 → 查看报告 → 调整计划。

## 二、技术栈

| 层级 | 当前技术 |
|---|---|
| Web 主应用 | HTML、CSS、JavaScript ES Modules、esbuild |
| 浏览器扩展 | Manifest V3、Side Panel、后台 Service Worker |
| Windows | Electron、preload、IPC |
| Android | Vite、Capacitor、Java、SQLite |
| 浏览器存储 | localStorage（主状态）、IndexedDB（知识库、同步副本） |
| 账号与云同步 | Supabase Auth、PostgreSQL、行级权限策略 |
| 公告后台 | React、TypeScript、Cloudflare Workers、R2 |

## 三、角色与权限矩阵

| 操作 | 本机访客 | 已登录学习者 | 公告管理员身份 |
|---|:---:|:---:|:---:|
| 建任务、计时、看报告 | ✓ | ✓ | — |
| 导入课表、导出本机备份 | ✓ | ✓ | — |
| 同步自己的学习记录 | × | ✓ | — |
| 读取他人的私有学习记录 | × | × | × |
| 查看已发布公告 | ✓ | ✓ | ✓ |
| 保存草稿、发布、撤回公告 | × | × | ✓ |

> ✓ 可用；× 不允许；— 与该身份无关。公告管理权限不会授予学习账号的数据权限。

## 四、页面入口

主工作区按页面 ID 切换，不是九条独立 URL。

```text
学习
  page-learning-clock     学习钟 · 任务、专注计时
  page-report             学习报告
  page-tree               技能树

安排
  page-timetable          时间表 · 方案、课程、时间卡
  page-events             事务
  page-reminders          提醒

资料与设置
  page-knowledge-base     知识库 · 内嵌工作区
  page-health             健康 · 睡眠、运动
  page-settings           设置 · 外观、数据、插件

独立 HTML 入口
  knowledge-base.html     知识库页面
  account-portal.html     账号入口
```
