# 正文 1.2：知识库管理组件验收

范围：共享管理组件、原知识库存储、本机文件操作、组件行为与已有知识库工作区的同步。主应用两个设置入口的挂载及共享 AI 权限区域由主任务集成。

| 要求 | 实现结果 | 实际验证 |
|---|---|---|
| 默认只显示搜索、导入与资料列表 | 工具栏保留搜索、文件/文件夹导入；刷新、存储位置、存储授权、备份与恢复进入折叠区 | Chrome 桌面与 390px 大字号截图 |
| 共用文件管理组件 | `createKnowledgeManagement(api, options)` 支持同一控制器挂载多个 host，原 IndexedDB 为资料权威来源 | 两个真实 DOM 入口的导入、分类、重命名、移动、移出与恢复同步 |
| 行内菜单与选择后的批量操作 | 文件行只显示菜单；勾选后显示分类、移动、导出、移出、删除原文件 | 批量分类；另一个入口修改一份资料后，原批量操作明确报告 1 项完成、1 项失败 |
| 库内分类与磁盘移动分开 | 分类只写 `group`；移动通过现有本机文件服务操作真实路径 | 检查临时目录的原文件字节与移动后路径 |
| 重命名、移出与外部删除分开 | 重命名更新原记录及原生路径；移出只保留可恢复标记；删除原文件单独确认并进入本机服务的 `.trash` | 删除取消保留原路径，确认后原路径消失且回收目录有文件；原导入来源副本保留 |
| 保存、重开与同步 | 保留移出标记供原知识库扫描识别；初始工作区加载保留这些标记但不把已移出资料设为当前文档 | 刷新扫描与真正页面重载后，移出的原文件没有被重新加入 |
| 并发编辑保护 | 保存版本比较；检查同主页面及 iframe 内的未保存草稿；不覆盖冲突条目 | 真正编辑器中输入未保存草稿后，删除被阻止，磁盘正文未变；保存后可继续 |
| 备份与恢复 | 复用现有便携备份格式；补齐未预览的原生文件内容；恢复为新 ID 的副本 | 保存的正文进入备份且不携带原文件授权路径；恢复后原资料保留 |
| 保留操作上下文 | 无变化刷新按数据、搜索与选择签名保持原 DOM；数据真正变化后恢复有效菜单 | Chrome 断言刷新前后菜单与焦点对象相同 |
| 生命周期与主题 | 清理断开 DOM 的 view；仅更新组件自己的按钮状态；优先使用主壳主题变量 | 深色 390px/20px 截图，按钮使用深色主壳卡片颜色，无横向溢出 |

验证命令（工作目录 `web`）：

```powershell
node --test tests/knowledge-management.test.mjs tests/knowledge-management-browser.test.mjs tests/knowledge-native-browser.test.mjs tests/knowledge-library.test.mjs tests/knowledge-backup.test.mjs tests/knowledge-file-tree.test.mjs tests/knowledge-filesystem.test.mjs
```

结果：40/40 通过，0 失败。随后补充“删除未预览二进制时保留可备份快照”的保护与行为测试，重新运行 `node --test tests/knowledge-management.test.mjs`，7/7 通过。Chrome 测试使用隔离浏览器资料与临时文件目录；测试结束清理自身资源。初次受限运行的 Windows 进程查询被沙箱拒绝，后续获自动批准的提权测试完成。

截图已逐张查看：

- `web/test-results/knowledge-management-desktop.png`
- `web/test-results/knowledge-management-narrow.png`
- `web/test-results/knowledge-management-dark-narrow.png`

新增文件：`knowledge-management.mjs`、`knowledge-management-service.mjs`、`knowledge-management-styles.mjs`；组件测试及 HTML fixture。对已有 `knowledge-native-workspace.mjs`、`knowledge-workspace.mjs` 的修改只用于移出标记和当前资料同步。未修改主 HTML、主 runtime 入口或 data-management；未提交或发布。

## 后续集成：知识库 iframe 外观传播（正文 2.二 / 2.三）

经主任务追加授权，修复 `knowledge-workspace.mjs` 的 iframe 外观部分。已与外观实现核对 `MindStellarAppearance.getApplied()`、`getExtension()` 及父 window 的 `mindstellar:appearance-applied` 事件。内页现在读取主壳当前生效的预览/保存状态，按同一 `themeTokens` 生成配色，传递字号、字体、五类风格和几何参数，并同步高对比、护眼强度与减少动态。字体资源按需加载；独立页面仍可读取基础外观并正常使用。

`srcdoc` 的地址 origin 字符串是 `null`，同源判断改为安全访问父 document，避免错过宿主 API。`pagehide` 清理父页面和系统/存储监听，`pageshow` 恢复监听并重新同步。

专用真实浏览器回归 `knowledge-appearance-propagation-browser.test.mjs` 先复现扩展风格未传播（RED：预期 brutalist，实际 undefined），修复后验证：

- 实际主壳与实际主题编辑器中的预览、取消、保存、停用立即传播到知识库 srcdoc 内页。
- 颜色与主壳一致，字号/字体改变，brutalist/editorial 的边框/圆角/阴影实际生效。
- 高对比、护眼强度、深色和关闭动效同步；移除 iframe 后父级监听数量归零。
- 独立知识库仍使用已保存的基础外观；390px 下无横向溢出。

测试为避免改动主任务负责的打包产物，在真实主壳 iframe 中载入当前 `knowledge-base.html` 与源码；最终插件包由主任务重建。

```powershell
node --test tests/knowledge-appearance-propagation-browser.test.mjs tests/knowledge-native-browser.test.mjs tests/knowledge-management-browser.test.mjs
```

结果：4/4 通过，0 失败。已查看 `web/test-results/knowledge-appearance-hosted.png` 与 `web/test-results/knowledge-appearance-hosted-narrow.png`。
