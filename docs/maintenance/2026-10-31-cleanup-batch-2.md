# 第二批清理：历史桌面临时成品归档（2026-10-31）

状态：两份旧临时成品完成压缩、全部文件读回和 SHA-256 校验后，已删除对应的两处 tmp 原目录。共归档 **214 个文件**，原文件 **756.14 MiB**，保留 ZIP **313.81 MiB**，本批逻辑文件体积净减少 **442.34 MiB**。0 项失败，0 项跳过。

与第一批合计净减少约 **1.63 GiB**。这是被删除文件体积减去新归档体积的估算，不是磁盘空闲空间的实时变化；未计 KB 级盘点记录。

## 本地归档

| 归档 | 文件数 | ZIP 大小 |
|---|---:|---:|
| [desktop-first-build-2026-10-08.zip](../../archives/desktop/desktop-first-build-2026-10-08.zip) | 73 | 156.78 MiB |
| [desktop-precloseout-2026-10-08.zip](../../archives/desktop/desktop-precloseout-2026-10-08.zip) | 141 | 157.03 MiB |

ZIP 按原目录名包含顶层文件夹、全部子目录和空目录，文件路径结构已逐项比较。归档位于本机 archives/desktop/，通过新增 archives/.gitignore 排除二进制归档；未修改根忽略规则。归档未上传，源码 Git 基线不包含这些历史安装包，应继续保留本地 ZIP。

## 已移除的临时目录

- tmp/desktop-first-build-2026-10-08/：73 个文件。
- tmp/desktop-precloseout-2026-10-08/：141 个文件，连同其历史测试配置一起保存在 ZIP。

这两份成品与现存版本有独有内容，故先完整归档，而非直接去重删除。删除前再次确认源目录和归档路径均在本工作区内，未包含目录联接或符号链接，所有源文件仍与清单相同，且不存在占用进程或活动 DevTools 端口。仅使用原生 PowerShell Remove-Item -LiteralPath 删除这两处明确目录。

## 验证结果与保留内容

- 每个 ZIP 的全部文件已完整读回，经 CRC 与 SHA-256 验证，214/214 与源文件一致；文件名、目录集合及文件数量均完全对应。删除后再次核对整个 ZIP 的 SHA-256，与删除前一致。
- 两处临时源目录均已不存在，逐项删除日志与清单一致。
- desktop/dist/MindStellar-win32-x64/ 与 desktop/dist/personal/MindStellar-win32-x64/ 继续保留；其中两套 MindStellar.exe、app.asar 的 4 个文件哈希保持不变。桌面启动器仍指向 personal 成品。
- Git 基线清单中的 1521 个文件哈希全部不变。main 仍为 337c207af21ee8d873e03e650d6cc52fbc7d1c65，基线分支仍为 8ebede98cb41dc97d7d04058d90ef0db60b6a9f7，原暂存区未变。
- 个人备份、工具链、依赖和此前保留的未知用途材料不在本批删除范围。
- 本轮未启动历史程序，也未重新运行产品全套测试；本轮通过指归档内容与清理范围完整性。

## 按需恢复

使用 Windows 解压功能，将对应 ZIP 解压到工作区的 tmp/ 下，即可恢复原顶层目录。恢复前确认同名目录不存在，不覆盖当前成品或工作源码。源文件原始修改时间、长度和 SHA-256 保存在删除前清单中；Git 文本回滚与历史二进制恢复是两件独立操作。

## 证据

- [删除前文件及目录清单](2026-10-31-cleanup-batch-2-plan.json)
- [归档创建与逐文件校验记录](2026-10-31-cleanup-batch-2-archive-proof.json)：在删除之前生成，其中 sourcesDeleted=false 表示该阶段原件仍在；后续删除结果以下两份记录为准。
- [实际删除日志](2026-10-31-cleanup-batch-2-results.jsonl)
- [清理后验证记录](2026-10-31-cleanup-batch-2-verification.json)

首次归档准备曾因 Windows 默认 GBK 与 UTF-8 清单不一致而停止，当时尚未创建归档或删除源文件；改为显式 UTF-8 后完成本批操作。
