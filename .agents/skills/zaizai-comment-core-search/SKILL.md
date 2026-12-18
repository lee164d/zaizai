---
name: zaizai-comment-core-search
description: 在在每日搜寻。用中日韩 TikTok 同声作品和评论筛选人猫美学切换。
---

先读根目录 README.md 和 docs/research/pro-pool.md。使用用户指定的浏览器和时限。先按 AGENTS.md 验证右侧页面可读，未通过时不建遍历任务，不切到公开索引。逐条查重，记原帖、日期、用声片段、账号常态、关键帧与评论。前后各五条可得时取同口径中位数，缺后窗标暂估。分清评论原话和情绪推断。相同素材跨平台只算一次。

本地建档用 `node tools/init-comment-search.cjs --run 日期代号 --workers N`（代号用英数字或短横线）。N 为含主任务的可用独立浏览数。建档只生成分工表 coverage.json，不启动浏览。主任务按表实际派发，每人逐号写回 w组号.json，补查更新同一记录，暂停信息只写任务状态，避免共用标签页。逐号查到七天边界，跳过已核原帖，记录无新作、无符合项或候选及依据。截断、受阻、未查均不算已核；有空位优先补缺。主任务按同曲片段和玩法合并，保留独立作者，跨平台同作只计一次，按国汇报覆盖和缺口。遵守 AGENTS.md，保留 preflight.cjs 的时间与授权检查。结束用 tools/export-search-timeline.cjs 从本轮 ledger.json 导出时间线，缺项说明原因。

<!-- END-OF-SKILL: zaizai-comment-core-search -->
