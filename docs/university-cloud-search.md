# 全国高校搜索：正式云底表接入验收

`web/modules/university-search.mjs` 使用网页现有 `MindStellarAccountConfig` 中的公开 Supabase 地址和 `sb_publishable_` key。优先匿名 GET `rest/v1/university_directory` 并联查入口表，不发送用户令牌、Cookie 或服务端密钥，不执行写入。正式静态域名不请求本机 `/api/universities`；云请求失败使用随应用发布的全量快照。localhost 环境额外保留本机 API 后备。

搜索支持校名、省份、学校标识码和完整别名。每次返回最多 40 条和准确总数。打开导入页即加载全国目录；筛选时清除上一所学校的入口，避免名称和网址串校。学校身份始终可选择，只有人工确认或官方导航核验入口可自动填入。第三方来源、核验时间、人工确认与实测字段均保留，不将 source_recorded 升级为已核验。网页粘贴网址、文件导入与包含 MIT/NOTICE 的本地快照继续保留。

正式项目 `kizoeudcpkfwyjtgicfn` 实际只读查询确认：3196 所学校、2737 个入口；anon 有 SELECT，没有学校 INSERT/UPDATE，也没有入口 UPDATE 权限。两表均有 anon/authenticated 的 SELECT RLS policy。这是正式数据库的当前证据，替代早期文档中“迁移尚未执行”的历史状态。

验证命令：

```powershell
node --test web/tests/university-search.test.mjs web/tests/university-import-browser.test.mjs
$env:UNIVERSITY_LIVE='1'
node --test web/tests/university-search.test.mjs
```

本次常规测试 4 项通过、1 项真实网络测试默认跳过。Chrome 实际操作覆盖默认全国 3196/多所选项、清华大学选择、北京大学未核验入口留空、安徽师大已核验入口，以及 390px 窄屏无横向溢出。截图位于 `tmp/university-search-desktop.png` 和 `tmp/university-search-narrow.png`。

真实匿名 REST 曾成功返回北京大学及入口，修改后的搜索函数也成功返回全国 3196 与清华大学。后续 live 重跑受到当前机器到 Supabase 的 TLS `ECONNRESET` 影响而失败；没有将此失败记作通过。云结构/只读权限由 Supabase 直接查询再次确认。正式页面发布后的跨域云搜索验收仍需在可访问 Supabase 的网络执行，不能将本次 Chrome 的本机 API 后备路径当作正式站云端请求证据。

本次未修改构建产物、其他端或部署环境。父任务负责统一构建和发布。
