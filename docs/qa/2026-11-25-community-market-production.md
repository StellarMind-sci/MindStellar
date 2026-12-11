# 公开插件市场生产迁移验证

- 项目：`kizoeudcpkfwyjtgicfn` / MindStellar，迁移前 `ACTIVE_HEALTHY`，PostgreSQL 17.11。
- 2026-11-25 06:49 UTC 执行一次 `community_plugin_market` 迁移，服务器编号 **20261125064930**。
- 本地文件已对齐为 `supabase/migrations/20261125064930_community_plugin_market.sql`。
- 生产 `supabase_migrations.schema_migrations.statements` 与本地文件完整 UTF-8 字节 SHA-256 一致：`8f05c2438ccfe16ce0b3ab5d5b59af2d453322eebda6852cdc72d2816b1ef1c7`。
- 迁移前已确认 `auth.users`、`auth.sessions`、`account_profiles`、`account_plugin_library` 和会话校验函数存在，公开市场 schema/RPC 尚不存在。现有 `can_read()` 与本地隔离测试所用定义一致。

## 生产回读

4 个公开 RPC 均为 `SECURITY INVOKER` 并固定空 `search_path`。内部受控函数固定空 `search_path`；匿名仅获 catalog/download 执行权。

| 检查 | 结果 |
| --- | --- |
| `community_private.plugins` RLS | 已启用 |
| 匿名直接读表/写表 | 无权限 |
| authenticated 直接 SELECT / INSERT / UPDATE / DELETE | 均无权限 |
| publish 作者来源 | `auth.uid()`，调用参数不接受 author/owner/user |
| publish 会话要求 | 使用现有有效 session + active profile 校验 |
| 匿名 catalog HTTP | 200 |
| 匿名 download 不存在的只读探针 ID | 400 / `community_not_found`，确认下载 RPC 可调用 |
| 匿名 publish / withdraw HTTP | 401 / PostgreSQL `42501`，函数执行权被拒绝 |
| 匿名查看 mine | 400 / `community_login_required` |

HTTP 检查仅使用应用现有 publishable key，不使用用户会话。未写入示例插件、未读取个人资料。完整结构、权限、签名和 HTTP 证据见同目录 `2026-11-25-community-market-production.json`。

## 回归与 advisories

迁移编号对齐后重新运行 `node supabase/tests/community-plugin-market.mjs`，PASS：公开/私有隔离、作者与会话权限、格式和摘要校验、幂等重试、撤回标识保留、注销清包、分页。

生产安全 advisories 新增一条 INFO：私有插件表启用了 RLS 但没有策略。这是本实现的拒绝直接表访问设计，访问由受控函数完成；没有为消除提示扩大表权限。说明：[RLS enabled no policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)。

其余与迁移前相同：3 个既有私有账号表的同类 INFO，以及既有 leaked-password-protection WARN；本轮未修改认证配置。说明：[Password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)。
