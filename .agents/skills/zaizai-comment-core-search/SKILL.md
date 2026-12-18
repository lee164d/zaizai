---
name: zaizai-comment-core-search
description: 在在每日搜寻。中日韩全量遍历，先看作品再验同声，分榜评估人猫美学切换。
---

先读根目录 README.md 和 docs/research/pro-pool.md。使用用户指定的浏览器和时限。先按 AGENTS.md 验证右侧页面可读，未通过时不建遍历任务，不切到公开索引。逐条查重，记原帖、日期、用声片段、账号常态、关键帧与评论。前后各五条可得时取同口径中位数，缺后窗标暂估。分清评论原话和情绪推断。相同素材跨平台只算一次。

本地建档用 `node tools/init-comment-search.cjs --run 日期代号 --workers N`（代号用英数字或短横线）。N 为含主任务的可用独立浏览数。建档只生成分工表 coverage.json，不启动浏览。主任务按表实际派发，每人逐号写回 w组号.json，补查更新同一记录，暂停信息只写任务状态，避免共用标签页。逐号查到七天边界，跳过已核原帖，记录无新作、无符合项或候选及依据。截断、受阻、未查均不算已核；有空位优先补缺。主任务按独立作品去重，另按同曲片段和玩法复核扩散，保留独立作者，跨平台同作只计一次，按国汇报覆盖和缺口。遵守 AGENTS.md，保留 preflight.cjs 的时间与授权检查。结束用 tools/export-search-timeline.cjs 从本轮 ledger.json 导出时间线，缺项说明原因。

逐帖先按 README 第零项记录 opening（首秒原帧、静音期待、原声增量、判断及缺口），再将 README 三问写入 posts[].review。先记 baseline（同龄同指标相邻中位数、样本量与倍数，主页数字不能当赞）、structure（秒点和可复用的表现手法）、gain（一个主看点及目标观众的观看理由，允许人猫仅在场）。再核同声和评论。补 work（跨平台同作统一原帖链接）、frame（帧路径或秒点）、reason、gap、grade。缺项说明原因，未看原片不评级。D 可只记等级和理由。

- S/A 补 marks（README 顺序五个整数）、femaleOriginal、verifiedLikes（实核数字）、marketEvidence、feedback（原评和推断分开）、action（强化主看点的具体方式，可写光色、机位等）。S 每项至少成立，另附 remake 独立改拍链接并核实同段同玩法。A 市场至少成立。
- B 补 specialty 和 strength（单项 3～5）。C 补 signal（含日期、信号依据及来源）、independent（近期已核独立改拍作者数，未知留空）。同一趋势合并为一项，保留全部原帖。
- 执行 node tools/rank.cjs 任务目录。工具只排序人工核实的记录。交付前逐组核链接，未评级或材料不足归待核。无 S 不试做，仍交付其他榜及缺口。

对重点候选另做 README「从候选到一次变装」，不改三榜分数。先按原曲逐 8 拍或念白重音、关键处逐帧对照不同参与者，原帧图标明期待与释放。标出玩法共性与可变部分，选一个主看点，单验人猫首秒。沿一条情绪弧写清如何递进、同拍兑现及前后状态，再查目标女性需求变化、多厂商上新、多个 10 万粉以上服饰 KOL 的独立采用与反馈，附可核来源。交代选品如何改变取舍，区分商业优先、内容优先和暂缓。无 S 可拆解，不进入试做。

<!-- END-OF-SKILL: zaizai-comment-core-search -->
