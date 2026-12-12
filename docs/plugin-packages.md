# 插件包格式

插件市场按需下载官方插件，下载后先核对目录固定的 SHA-256，再将包原子写入 IndexedDB。卸载仅删除插件代码，学习记录与插件数据保留。第三方包只能通过本地 `.mindplugin` 文件导入，预览确认后安装。

`.mindplugin` 是 UTF-8 JSON，文件上限 32 MB：

```json
{
  "manifest": {
    "schemaVersion": 1,
    "id": "study-cards",
    "name": "学习卡片",
    "version": "1.0.0",
    "description": "用一张卡片复习一个知识点。",
    "tags": ["学习", "知识"],
    "kind": "sandbox",
    "entry": "index.html"
  },
  "files": {"index.html": "<!doctype html><html lang=\"zh-CN\"><meta charset=\"utf-8\"><body>学习卡片</body></html>"}
}
```

ID 为小写英文、数字与连字符，不能使用 `ai-advisor`、`knowledge-base`、`skill-tree` 等官方保留 ID。版本采用 `主版本.次版本.修订号`，标签最多 12 个，每个最多 32 字符。第三方 `kind` 必须是 `sandbox`，入口必须是 `index.html`，不得使用“官方”或 `official` 标签。`apiVersion` 可以省略，提供时必须为 `1`；未知 schema/API 版本拒绝安装。

第三方入口应为自包含 HTML，将 CSS/JavaScript 内联，图片等使用 data URL。它在无同源权限的 iframe 中运行，不能访问宿主 DOM、学习记录、其他插件数据或本机目录。示例：[学习卡片](study-cards.mindplugin)。

宿主提供 `await mindstellar.storage.get(key)` / `await mindstellar.storage.set(key, value)`，只能读取和写入当前插件的数据。键允许英文字母、数字、下划线、点和连字符，长度 1–80；原型相关保留键被拒绝。值必须可 JSON 序列化，单值限制 256K 字符，每个插件合计限制 1M 字符；最多同时处理 4 个请求。卸载保留这些数据。桥接消息检查 iframe 来源、隔离 origin、随机通道和操作白名单，不开放其他宿主能力。

官方包由构建过程生成，`kind: "official"`、`entry: "entry.js"`，只能从内置目录下载。目录摘要是原始 UTF-8 包全文的 SHA-256，不从包内读取。构建使用 `JSON.stringify({manifest, files})`，解析和存储保持属性顺序，供重新打开时再次校验。

`createPluginPackageStore()` 的 `list/get/put` 使用同一 `{manifest,files}` 数据形状，`get` 无记录时返回 `null`。`put` 在同一 IDB 写事务中读回核对，失败回滚；`remove` 只操作独立 `mindstellar-plugin-packages` 数据库的 `packages` 表。导入调用 `parsePluginPackage(text)`；受信任目录下载调用 `downloadPluginPackage(url,{expectedSha256,expectedId,signal,onProgress})`，进度为 `{loaded,total,percent}`，无法预知长度时后两者为 `null`。
