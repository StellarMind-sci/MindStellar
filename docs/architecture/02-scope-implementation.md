# 知星｜功能范围与实现

## 一、模块范围

| 模块 | 已有功能 | 使用边界 |
|---|---|---|
| 学习钟与报告 | 任务、专注、学习记录、统计 | 普通计时不要求登录或安装技能树 |
| 课表与提醒 | 方案、时间卡、教务导入、事务提醒 | 导入先预览；系统通知需设备授权 |
| 知识库 | 笔记、文件、分类、网页摘录 | 网页摘录需浏览器扩展授权 |
| 技能树、AI、心流 | 节点进展、模型对话、专注监测 | 可选插件；模型连接、监测能力分端提供 |
| 账号同步 | 网页与侧栏同步学习记录、知识资料 | 不同步设备目录、权限和本机凭据 |
| 备份恢复 | 导出、导入；安卓每日备份 | 备份是快照，不等于账号同步 |
| 公告发布 | 草稿、发布、撤回、客户端读取 | 不构建安装包，不自动安装更新 |

## 二、核心流程

```text
专注     选任务 → 开始 / 暂停 → 结束 → 写学习记录 → 刷新报告
导课表   采集 → 格式转换 → 比较新旧课程 → 预览确认 → 保存
云同步   本机编辑 → 提取变更 → 按账号合并 → 另一端更新
发公告   保存草稿 → 发布快照 → 客户端刷新；撤回后不再返回
```

## 三、核心数据模型（字段节选）

**Web｜主学习状态** · 普通对象，不是关系表。

```text
tasks[]          id, title, subject, priority, deadline, completed
sessions[]       id, taskId, startAt, endAt, durationSec, mode
timetable        plans[], semesters[], courses[], selectedPlanId
dayRecords       日期 → 当日评分、备注

sessions[].taskId → tasks[].id    一项任务可关联多次学习；也可不关联任务
```

**Android｜SQLite** · 学习实体按集合存储，不是一项功能一张表。

```sql
CREATE TABLE entities (
  collection TEXT NOT NULL, id TEXT NOT NULL, payload_json TEXT NOT NULL,
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection, id)
);

CREATE TABLE app_meta (
  id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, value_json TEXT NOT NULL,
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
```

**云端｜PostgreSQL** · 账号资料和学习副本分开。

```text
account_profiles
  id           uuid     主键 → auth.users.id
  display_name text     昵称
  avatar_path  text     头像路径
  revision     bigint   资料版本

study_sync_records
  owner_id     uuid     所属账号 → auth.users.id
  record_key   text     记录键
  stamp        text     版本戳
  payload      jsonb    记录内容
  主键：(owner_id, record_key)
```

## 四、接口清单

```text
公告后台 · HTTP
  GET   /api/announcements     公开已发布公告
  GET   /api/admin             管理员读取草稿与发布状态
  POST  /api/admin             管理员保存、发布、撤回

账号云端 · RPC
  merge_study_records          按账号与记录键合并较新版本

Windows · IPC
  mindstellar:directory        访问已授权本机目录
  mindstellar:advisor          调用桌面 AI 连接

Android · 原生存储桥
  saveState                    保存当前快照
  replaceState                 替换数据库快照（仓库方法）
```

[安卓建表源码](../../mobile/src/sqlite-repository.mjs) · [账号表](../../supabase/account-schema.sql) · [云同步表](../../supabase/migrations/20261127090000_study_records.sql)
