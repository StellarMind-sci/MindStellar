# MindStellar Android 离线迁移设计

## 目标

在不覆盖根目录原始 `知星MindStellar-v2-streak.html` 的前提下，创建一个名为 `MindStellar` 的 Capacitor Android 应用。应用继续使用现有界面和业务逻辑，但在移动端以独立副本运行，并把业务数据持久化到原生 SQLite。

## 范围与约束

- 原始 HTML、现有 JSON 备份文件保持不修改，作为浏览器回退版本和旧数据来源。
- 新工程位于 `mobile/`，应用 ID 固定为 `com.mindstellar.study`，显示名为 `MindStellar`。
- 第一阶段离线优先，不实现登录、云同步、后台联网同步。
- Capacitor 与官方 Android 平台保持同一主版本；Android 最低 API 24。
- SQLite 数据表以实体行保存，不把整个应用状态作为一个 localStorage JSON 唯一副本。
- 每个实体行都有 `id`、`createdAt`、`updatedAt`；已有旧数据迁移时补齐缺失时间戳。

## 数据架构

采用 `entities` 行级表和 `app_meta` 元数据表：

- `entities(collection, id, payload_json, createdAt, updatedAt, position, PRIMARY KEY(collection,id))`
- `app_meta(key, value_json, createdAt, updatedAt)`

集合包括 `goals`、`streak`、`tasks`、`sessions`、`spHistory`、`skillProgress`、`skillHistory`、`events`、`sleepRecords`、`exerciseRecords`、`keyDates`、`dayRecords`、`weeklyExtensionCount`、`promptTemplates` 与 `settings`。现有前端继续消费熟悉的 `state` 形状，由 `state-codec` 负责 state 与 SQLite 行之间的双向转换。

所有 `saveData()` 调用在移动端进入串行写入队列；每次状态改变都会把受影响行立即 upsert，并删除已不存在的行。应用切后台、退出前和可见性变化时额外 flush 队列。SQLite 写入失败不清除内存状态，并通过界面提示用户。

## 启动、迁移与备份

1. 启动时打开 SQLite、创建/升级 schema，并读取数据库快照。
2. 若数据库为空，尝试读取旧 `studyCockpitData_v2` localStorage；通过严格校验和归一化后导入 SQLite，成功后不再把它作为主数据源。
3. 若当天没有启动备份，则先 flush 当前数据，写入应用私有目录 `backups/mindstellar-YYYY-MM-DD.json`，并在 `app_meta` 记录日期和文件名。
4. “导出备份”生成当前 SQLite 快照的 JSON，通过 Capacitor Share 分享；浏览器开发模式仍提供下载回退。
5. “导入备份”先读取并校验 JSON 的应用标识、schema 版本、集合类型、ID 和时间戳；错误格式直接拒绝，不触碰当前库。校验成功且用户确认后，先生成 `before-import` 备份，再在 SQLite 事务中替换快照，最后刷新界面。

## 移动端 UI

不重写业务页面，移动副本追加窄屏样式：系统字体回退、导航/状态条横向滚动、触控目标至少 44px、卡片和弹窗适应安全区、报告控制栏与任务输入在窄屏重排、避免输入框自动缩放。html2canvas 通过 npm 打包到本地，移除核心字体与脚本 CDN 依赖。

## 验收标准

- `mobile/` 具备 `npm test`、`npm run build`、`npm run cap:sync` 和 `npm run android:build` 入口。
- 测试覆盖：state 编解码往返、旧数据时间戳补齐、更新/删除行识别、错误备份拒绝、导入前备份顺序、每日备份幂等。
- 本机可完成 Node/Vite 构建和静态范围审计；Android APK 只有在安装 Android Studio、SDK、Gradle/Android build tools 后才声明可生成。
