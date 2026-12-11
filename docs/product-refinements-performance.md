# 2026-11-12 界面修订与性能验收

1. Logo：保留原始品牌图，新增透明衍生 PNG。侧栏和关于页使用其 alpha 蒙版跟随主题文字颜色；网页 favicon 与桌面窗口引用透明 PNG。移动公共资源已加入透明图。未重打包安装程序。
2. 公告入口改为扩音器，与提醒铃铛区分，保留未读、重要和更新状态标记。
3. 公告弹窗通过 inset:0 与 margin:auto 居中；新增第一代 1.0.0 发布公告，应用内置副本确保在线检查失败仍可阅读。
4. 移除设置“页面”入口。主侧栏核心与拓展分组内部可拖拽排序，Alt+上下方向键可移动，顺序持久化；停用插件不会丢失原顺序。
5. 关于页增加版本信息块、三段标题与支持分享区域，限制正文宽度。
6. 设置搜索入口改为完整按钮，输入与结果在中央搜索弹窗展示，支持键盘选择及定位展开高亮。

## 性能证据

使用 performance-resource-optimization-engineering 技能。Windows 10.0.19045，Intel i7-6700HQ，Node 22.23.2，隔离 Chrome。5000 条生成的学习记录，真实应用侧栏刷新路径，每轮 20 次，2 轮预热后保留 10 轮。阻断外部 HTTPS，CPU 采样开销两组一致；后台其他应用未严格隔离，不能视作目标设备全量评测。

基线：P50 209.1ms，P95 248.5ms，范围 188.3–248.5ms。
优化后：P50 92.8ms，P95 100.8ms，范围 78.2–100.8ms。
分位数按 nearest-rank 计算。P50 降低约 55.6%，仅代表该侧栏刷新工作负载，不代表整应用启动或所有操作提速。

证据：tmp/product-baseline.json、tmp/product-after.json 及对应 .cpuprofile。可复现：node web/tests/product-performance.bench.mjs <新标签>。基线未覆盖。

热点处理：统计改为单遍遍历，同一次刷新共享统计；以 WeakMap 缓存学习记录日期，startAt 变化时重新解析；避免重复读写卡片 innerHTML 和相同提示文本。相同数据每轮约 20 次 DOM 更新降低为 0。WeakMap 不强持有已删除记录，缓存无独立定时器或监听器。

透明图片 321901 字节，原图 1248206 字节；体积减少约 74.2%。工作区 bundle 因本次新增交互增加约 7 KiB，不宣称启动时间或内存下降。

## 验证

- node --test web/tests/workspace-navigation.test.mjs：5 项通过。
- node --test web/tests/product-refinements.test.mjs：6 条注释对应浏览器流程通过，覆盖透明像素、与提醒图标区分、弹窗几何居中、拖拽和键盘排序、刷新持久化、搜索定位、深色主题和 390px 窄屏。
- product-center.test.mjs、settings-content-width-browser.test.mjs、workspace-navigation-feedback-browser.test.mjs：共 4 项回归通过。
- node web/scripts/build-workspace.mjs：通过。

截图在 tmp/product-v2-notices.png、product-v2-search.png、product-v2-about.png、product-v2-brand-dark.png、product-v2-narrow.png。

本报告验收时尚无在线公告服务；后续公告已接通，当前状态见 [公告接通记录](announcement-connection-2026-11-12.md)。在线邮件服务仍未部署，沿用邮件客户端备用入口。GitHub 在线检查依赖网络可达。没有提交、推送或发布。

补充独立复测：tmp/product-after-confirmation.json，P50 99.4ms、P95 117.3ms，所有样本重复 DOM 更新仍为 0。相对基线 P50 降低 52.5%，与首轮结果方向一致。公告累计 30/60/90 次开关并 GC 后，监听器均为 253，DOM 节点为 2618/2620/2620，未出现持续累积；不据此宣称整体内存下降。
