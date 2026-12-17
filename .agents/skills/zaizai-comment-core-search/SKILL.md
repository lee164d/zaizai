---
name: zaizai-comment-core-search
description: "执行在在市场搜寻 V1。用于开启、恢复、校准三平台参考研究，核评论、作者和接力，并按时间线交接。"
metadata:
  version: "1.4.1"
---

# 在在搜寻

[日常判断](../../../MARKET_RESEARCH.md)管选样、评论和作者准入。[搜寻模块](../../../docs/research/SEARCH_MODULE.md)管右侧实操、逐帖卡和交付。本轮明确指令优先。

## 每次开启、恢复或校准

1. 先读当前 GitHub 入口、角色与商业边界、研究口径、执行模块、[Q&A](../../../docs/QA.md)及完整 Skill。读本期配置、session、正式账本、评论库和适用的参考。按[本地状态](references/local-context.md)区分本轮新开、继续、暂停和收尾。新开不沿用旧候选、结论、计数或授权。继续同一期保留查重与实际截止。
2. 明确本轮问题、人群、市场、平台、起点、原发、赞数、时长、作者口径、评论深度、外部操作范围、停止条件与第一步。按[运行说明](../../../docs/SEARCH_SETUP.md)执行 inspect、读到末尾、写真实理解、ack、verify。核 `full_skill_read`、`qa_read`、`fingerprint`、`end_marker` 及六项理解。指纹改变重读变化并换新回执。尚不能搜时只做允许的准备或收尾。

## 选择入口并一直核到作品

依[入口选择](../../../docs/research/SEARCH_MODULE.md#开工与入口选择)默认先查[专业趋势参与者](../../../docs/research/pro-participants.md)的外部用曲，再查目标女性独立改演。女性作者和观察源可独立开工，专项依指定线索。各路发现分记，事件合并。先用 `scripts/check-source.cjs --runs <outputs绝对路径> --id <完整作品ID>` 查本轮和历史，有分散账本就追加 `--ledger`，再判同账号和事件。保留上一跳与真实署名、标签、挂载音源或定向检索区别。读[评论细则](references/comments.md)再评，指向具体片段，核竞争解释、实读分母和回复归属。需要看作者时核目标站本人和不同非置顶原创。

## 对话、标记与交付

在[右侧原生页](references/browser.md)操作。逐节点说出实见、反例、取舍和下一步。转支前把原画面、片内时点、评论位置与来路保存为同一节点。遇阻记录缺口换路。本轮明确授权才标记，保留可核前后状态。按[制作参考](references/production.md)和[结果卡](../../../docs/production/TEST_CARD.md)处理获准的试作。

暂停用 `preflight.cjs pause` 取消旧回执效力。截止停止新增搜寻、展开与标记。审计证据、覆盖缺口和故障，分开计搜寻、等待、整理与制作时间。只清理确认由本轮开启的工作页，需交接的自有页保留。最后一律按[时间线复盘](../../../docs/research/SEARCH_MODULE.md#search-timeline-closeout)交一图、出处与决定，交付时用 `preflight.cjs close` 关闭本轮。

<!-- END-OF-SKILL: zaizai-comment-core-search -->
