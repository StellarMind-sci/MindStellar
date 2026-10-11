# 正式时间表验收记录

入口：`web/知星MindStellar-v1.0.html`。本次改动落在正式模块与 classic bundle，未修改已确认的演示代码。

## 已交付
- 标题进入时间表管理；保留右上角创建、导入、时间表设置三个入口。
- 时间卡设置显示选中时间表的全部卡片，标题右上角为简约图标加号。
- 设置标题和五个分类均使用 SVG 图标；抽屉、菜单支持轻动画及减少动态效果偏好。
- 编辑完整卡片资料、类型、星期、单双周/自定义周次及卡面显示字段；保存持久化，校验失败保留草稿。
- 卡片按真实分钟持续时间布局；本周重叠卡并排，未来卡在空位以非本周样式显示，已结束卡仅保留在管理列表。
- 时间轴编号、插入/删除、数值输入/时间选择器、隐藏时间段；保存按钮固定右下方，取消不写入。
- QQ好友、QQ空间、微信好友、微信朋友圈四个分享入口，生成当前周 PNG；可保存图片、系统分享或导出当前表 JSON。
- 系统面板选择真正的应用和收件人；不支持或取消时明确反馈，不自动下载、不声称已经发送。
- 保留旧学期、课程及其他页面数据；HTML 导入后通过显式复制转成新时间表，缺少钟点时间的旧卡可继续补全。

## 验证命令和证据
```powershell
& mobile/node_modules/.bin/esbuild.cmd web/modules/timetable-management-runtime-entry.mjs --bundle --format=iife --platform=browser --target=es2020 --outfile=web/scripts/timetable-management-runtime.js
node --test --test-reporter=spec web/tests/*.test.mjs
node --test --test-reporter=spec mobile/tests/*.test.mjs
npm --prefix mobile run build
```

- Web：85/85；移动端模块：26/26；本地 Vite 构建通过。
- 浏览器测试使用独立 Chrome profile，直接 `file://` 打开正式文件，阻断外部网络，不放宽文件跨域限制。
- 验证刷新持久化、计划独立性、校验失败不写数据、模拟存储失败回滚并保留草稿、时间轴取消、HTML 导入、旧表复制、PNG 文件签名、分享不支持降级、移动端无横向溢出。
- 独立复核的三项问题已添加 RED/GREEN 回归：切换类型不清空隐藏课程资料；禁止静默截断自定义周次；周次切换恢复键盘焦点。
- 桌面、卡片列表、编辑器、分享预览、390px 时间轴截图均已目视检查，文件为 `web/demos/formal-timetable-*.png`（仅验收截图，不是演示源码）。
- 移动源文件通过现有哈希校验同步脚本生成；native 分享适配器与 Android 返回键识别已测。

## 验证边界
没有进行 Android 真机安装、QQ/微信实际发送或朋友圈发布；未生成/发布 APK。系统可用分享目的地受设备和安装应用限制。
PDF 文本解析已有单元测试继续通过；本次未验证桌面 file:// 下 PDF.js worker 的平台兼容性。
Vite 保留 classic script 和大 chunk 警告；classic 文件已复制到构建输出，这些警告未阻止构建。
