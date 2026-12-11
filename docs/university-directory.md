# 全国高校目录：来源、导入与验收

身份主键为教育部十位学校标识码。底表覆盖 2026-06-17 名单 3196 所（普通 2952、成人 244），不含港澳台。不是“3196 所已支持课表导入”。

## 来源与许可

- 教育部原页：https://www.moe.gov.cn/jyb_xxgk/s5743/s5744/202606/t20260618_1441074.html 。本机 GET 成功获取原页及其两个 XLS 附件；网页检索工具重定向失败不等于源不可用。
- CourseSchedule：`app/src/main/assets/academic_school_directory.json`，3566 行，commit `ae1432dbc57807f66480141332db37acd9e861e9`。
- baoozak/timetable：`utils/schools.json`，1542 行，commit `e4b57dfa63359320ad0642aaf8c1f703e9236101`。
- 两仓库为 MIT。原 LICENSE 和 CourseSchedule 的 directory NOTICE 随 `web/data/university-sources/` 保存。NOTICE 说明部分互操作事实来自 WakeUp；本项目不复制其解析器实现、不继承它的兼容结论。学校官网导航是公开事实链接，不复制文章。
- `manifest.json` 记录每个文件原始 URL、抓取时间、SHA-256、Git commit。原 XLS 和 JSON 随仓库快照保存，重建无需逐校搜索。

## 可重跑流程

在仓库根目录执行，Python 需要 `xlrd==2.0.2`（`python -m pip install xlrd==2.0.2`）：

```powershell
node web/scripts/university-fetch.mjs
python web/scripts/university-parse-moe.py
node web/scripts/university-import.mjs
node web/scripts/university-discover-offices.mjs --per-province=12
node web/scripts/university-verify-logins.mjs
node web/scripts/university-check-entry-reachability.mjs
node web/scripts/university-publish.mjs
node --test web/tests/university-directory.test.mjs
```

已有快照时跳过 fetch。fetch 更新原始来源而非在线库；失败应停止流水线，不能继续用半更新来源。MOE 解析器校验两个分类计数与唯一标识码；下一年度计数变更必须审核后调整。导入器验证源哈希，按 Unicode NFKC 和空白归一后的完整名称匹配（包括已录入别名）；同名冲突、改名、附带校园描述、非公共 URL 都保留待核验，不进行猜测合并。人工确认的学校字段与入口不被批量导入覆盖；独立核验的官网导航也保留原核验日期。

批量官网发现从已有 `.edu.cn` 入口提取校域名，按每省前 N 所采样实际访问 HTTPS 官网。只有页面包含官方校名、直接导航锚文本明确为教务处/教务部等且目标仍在校域名下才发布入口。推导出的官网地址本身不是证据；访问失败、标题不符、无直接链接均记录于 `university-office-discovery.json`。可增大 N 覆盖更多学校，不需要维护逐校列表。当前只检查官网导航，未检查目标办公室站点可访问性，也没有自动登录。

## 后端与公开快照

`createUniversityDirectory()` 从服务器侧 `web/data/university-directory.json` 加载；`search({query,province,level,limit,offset})` 返回 `{items,total,limit,offset,coverage}`，query 匹配校名、标识码、别名、省份；limit 1–100。`get(code)` 返回学校或 null；`coverage()` 返回真实覆盖口径。`web/assets/university-directory.json` 是移动端同源备用快照，不含待核验原始候选。它保留学校与入口字段，文件大小比完整原始来源小。

SQL 迁移为 `supabase/university-directory.sql`，沿用本仓库独立 SQL 迁移方式；可重跑、启用 RLS，anon/authenticated 只读，服务端 service_role 才能调用批量导入函数。2026-11-22 已在正式数据库核对 3196 所学校和 2737 条入口；浏览器已从正式站匿名读取全国总数与清华大学。见 [发布验收](browser-release-2026-11-22.md)。如在新环境初始化，由项目数据库管理员执行该 SQL 后，使用服务端环境变量 `SUPABASE_URL` 和 `SUPABASE_SERVICE_ROLE_KEY` 运行 `node web/scripts/university-publish.mjs --database`，每批 100 学校；重复运行 UPSERT 不覆盖人工确认字段。不在浏览器中放入服务端密钥。

## 状态和实际覆盖

- `identityCount`：官方身份已收录。
- `schoolsWithEntry`：至少一个入口地址有来源记录，可能仍待核验。
- `schoolsWithAcademicOffice` / `schoolsWithLogin`：分别是教务部门官网与登录系统，不能互相冒充。
- `verificationStatus=source_recorded`：第三方源记录，`verifiedAt=null`；不能在需要核验的网址选择器中作为已核验入口。
- `verificationStatus=official_navigation`：实际官方页面导航证据，`verifiedAt` 是抓取日期；不是登录实测。
- `manual_verified`：保留给人工确认；导入器不会自动产生。
- `attemptable=true`：仅说明存在格式安全的公共 HTTP(S) 登录地址，可由用户尝试，不保证连通、登录或解析。
- `tested=true`：本项目完成真实课表提取验证；当前全部为 false，实测学校数为 0。
- `pendingMatches`：待核验源记录数，不是不同学校数；完整候选在服务器数据中。

最终数字以 `web/data/university-coverage.json` 为准。自动测试覆盖实际全量身份搜索、分页、非法参数、同名冲突、旧名保留、危险地址、第三方兼容不冒充实测、人工确认重导保护；不声称这些测试验证了外部账号登录。

## 最终核验记录（2026-11-17 UTC）

官网发现批量访问 355 所校官网；随后补查教务部门网站中的明确教务系统导航，排除实践、实习、研究生等专门系统，并单独执行 HTTP 可达性检查。上述“当前只检查官网导航”描述仅指第一阶段发现脚本，后两阶段证据分别保存在 `university-login-verification.json` 和各入口的 reachability 字段。

最终快照：3196 所官方身份，2361 所有第三方登录地址，186 所有教务部门官网导航证据，71 所有官方登录导航证据；共 2737 入口，232 个入口（174 所学校）实际 HTTP 可达，63 个本次未成功，2442 个未检查。1984 是待核验源记录数。本次真实课表读取成功数为 0；不覆盖或否定其他任务中的历史安徽师大验证链。

`reachability=accessible` 表示本次 HTTP 请求返回成功；`reachableAt` / `reachabilityCheckedAt` 是检查时间。`unavailable` 仅表示本次请求失败，不能推断永久停服；`unchecked` 为未检查。HTTP 可达不等于账号登录或课表读取成功。

安徽师大官方教务页 `https://tao.ahnu.edu.cn/index.htm` 的“教务管理系统（新版）”指向 `http://jw.ahnu.edu.cn/`，本次 HTTP 200；它与第三方提供但未单独核验的 HTTPS 根地址分别保留。公共快照内嵌两份 MIT LICENSE 和目录 NOTICE，供移动端分发。
