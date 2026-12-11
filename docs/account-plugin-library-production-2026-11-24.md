# 插件清单生产迁移 · 2026-11-24

已按本轮明确授权部署到 Supabase 项目 **MindStellar / `kizoeudcpkfwyjtgicfn`**。本次仅执行数据库迁移与核验，没有修改前端或发布 Pages。

## 发布记录

- 执行前项目状态：`ACTIVE_HEALTHY`，PostgreSQL `17.11.0.019`。
- 执行前两张目标表不存在；已有两条账号迁移保留不变。
- 原审查文件：`20261124051754_account_plugin_library.sql`。
- 连接器实际生成并记录版本：**`20261124133258` / `account_plugin_library`**。
- 仓库现为 [20261124133258_account_plugin_library.sql](../supabase/migrations/20261124133258_account_plugin_library.sql)，仅重命名，SQL 未改变；测试及文档引用已更新。不要再使用原版本号重复应用。
- 原文件与重命名后的 SHA-256 相同：`F299278E92F24104494783A590EAD110F4387D8889AB4D24A9FACA81F0613E84`。
- 生产迁移历史内保存的 SQL 与实际提交的已审查 SQL **逐字符相同**。

部署前后均运行 `node supabase/tests/account-plugin-library.mjs`，均返回 `PASS PostgreSQL`、exit 0。该隔离 PostgreSQL 验收覆盖同账号两份有效会话、重复加入保留偏好、其他账号读/新增/更新/删除隔离、错误会话和匿名角色。

## 生产回读

| 核验项 | 实际结果 |
| --- | --- |
| `public.account_plugin_library` | 5 列，`(user_id, plugin_id)` 主键；名称、类型、插件 ID 检查约束齐全；默认启用为 true |
| `public.account_plugin_preferences` | `user_id` 主键；自动恢复默认 false |
| 外键 | 两表均关联 `auth.users(id)`，只在用户被删除时级联删除其所属新表记录 |
| RLS | 两表均开启；实际切换为 `authenticated` 后 `row_security_active` 均为 true |
| 策略 | `USING` 与 `WITH CHECK` 同时要求 `user_id = auth.uid()` 及 `account_private.can_read()` |
| 会话判断依赖 | 既有函数要求匹配 `auth.sessions`、未过期的 `not_after`、active 账号资料；空 search_path；authenticated 可执行，anon 不可执行 |
| 无会话角色验证 | `authenticated` 无 JWT 会话时 `account_private.can_read()` 返回 false |
| 匿名与公共权限 | anon 对两表 SELECT/INSERT/UPDATE/DELETE 均为 false；PUBLIC 表授权数为 0 |
| 清单更新范围 | authenticated 可 SELECT/INSERT/DELETE，但 UPDATE 仅限 `enabled`；`user_id/plugin_id/name/kind` 均不可更新 |
| 偏好权限 | authenticated 可 SELECT/INSERT/UPDATE；不能 DELETE，行归属仍由 RLS 约束 |
| 迁移历史 | 新增且仅新增本次版本 `20261124133258`，原两条迁移仍在 |

核验通过系统目录、权限函数、迁移历史及只读角色检查完成，没有查询个人清单、账号、会话、头像或其他个人内容；没有插入生产测试账号或测试记录，也没有修改现有业务数据。

原始结构与权限核验结果保存于 [production-migration-verification.json](../tmp/current-plugin-acceptance/production-migration-verification.json)。

## 安全顾问结果

部署前后结果相同，没有新增告警：原有三张 `account_private` 后台表的 RLS 无策略 INFO，以及泄露密码保护未启用 WARN。本次不更改这些既有配置。对应说明为 [RLS 无策略检查](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) 与 [泄露密码保护](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)。
