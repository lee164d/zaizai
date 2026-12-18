---
name: zaizai-comment-core-search
description: 在在每日搜寻。用中日韩 TikTok 同声作品和评论筛选人猫美学切换。
---

先读根目录 README.md 和 docs/research/pro-pool.md。使用用户指定的浏览器和时限。逐条查重，记原帖、日期、用声片段、账号常态、关键帧与评论。前后各五条可得时取同口径中位数，缺后窗标暂估。分清评论原话和情绪推断。相同素材跨平台只算一次。

本地建档用 `node tools/init-comment-search.cjs --run 日期代号`（代号用英数字或短横线）。建档默认暂停。遵守 AGENTS.md，保留 preflight.cjs 的时间与授权检查。结束用 tools/export-search-timeline.cjs 从本轮 ledger.json 导出时间线，缺项说明原因。

<!-- END-OF-SKILL: zaizai-comment-core-search -->
