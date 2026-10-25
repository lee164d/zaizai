# 同帖重复观测：已有的时间维度

审计已有文件中的 **6 个原帖、28 次记录读取**，其中 21 次包含完整详情赞藏评，5 帖有重复完整详情读数。这是历史记录审计，**不是本次新增浏览 28 次**。主页卡片、未加载计数及重复未变读数均保留，汇总转录不增计。

以下时间全部为 **2026 年北京时间（UTC+8）**；数字顺序为 **赞／藏／评**。净变化只是最早与最晚完整详情累计计数之差。

## 同口径完整详情

| 原帖 | 最早完整详情读取：时间；赞／藏／评 | 最晚完整详情读取：时间；赞／藏／评 | 净变化 | 可以说 | 不可以说 |
|---|---|---|---|---|---|
| [JOY京东打工日记 · NEON](https://www.xiaohongshu.com/explore/6ad5adb1000000002f0336c6) | 10-20 22:58:45；1813／89／167 | 10-25 02:52:23；2081／111／178 | +268／+22／+11 | 跨轮仍有累计互动增长。 | 据编辑日期判断最早跟进，或把当前标签回填首发。 |
| [天猫 · NEON](https://www.xiaohongshu.com/explore/6ad6ece00000000028026eb4) | 10-20 17:37:13；105／8／19 | 10-25 10:35:07；1332／119／171 | +1227／+111／+152 | 早期至后续读取累计数增加；也保留了同数回访。 | 从稀疏采样精确定位起爆时刻，或将间隔不同的增量直接比快慢。 |
| [淘小宝 · 飞行购物车](https://www.xiaohongshu.com/explore/6ad6125e000000002f03366c) | 10-23 03:07:30；709／56／63 | 10-25 03:50:52；1246／95／82 | +537／+39／+19 | 两次详情读取之间赞藏评均增加。 | 把编辑日期当首发，或把增长归因于跟热点。 |
| [美的Midea · 大水理论](https://www.xiaohongshu.com/explore/6ad89685000000003101f2d2) | 10-23 03:19:10；28／24／30 | 10-25 04:01:34；39／26／39 | +11／+2／+9 | 该帖确有小幅累计增加；后两次藏评不变。 | 把含抽奖的互动当作纯自然认可，或仅据低值否定该趋势。 |
| [88VIP · 规矩不能坏 看剧不烧心](https://www.xiaohongshu.com/explore/6ad1bfe6000000001b030e4f) | 10-20 17:48:32；447／153／22 | 10-25 03:05:52；444／154／24 | -3／+1／+2 | 实际保存的赞数下降，后两次详情数相同。 | 据此认定内容衰退、撤赞原因或没有新增曝光。 |

88VIP 的中途主页另读到 448 赞，形成 **447（详情）→448（主页）→444（详情）**。不抹平下降，也不判定是撤赞、缓存、平台校正还是记录误差。天猫两次 1115／93／123与88VIP两次 444／154／24，均是有时间记录的无变化回访。

## 主页到详情：单列，不合并计量口径

| 原帖 | 较早主页读取 | 后续完整详情读取 | 可说／不可说 |
|---|---|---|---|
| [淘小宝 · NEON](https://www.xiaohongshu.com/explore/6ad734eb000000000c00f713) | 10-23 03:06:18；1104赞，藏评未读 | 10-25 03:50:50；1769／69／63 | 有两次可核读数；但只有一次完整详情，不能补造早期藏评或并入上表净变化。 |

## JOY：同一帖的实际标签也在变化

| 读取时点 | 当时可核实的正文标签 | 原始证据 |
|---|---|---|
| 10-20 22:58:45 | #JOY的打工日记、#JOY大王、#跳舞鸡、#大湾鸡、#NEON、#NEON翻跳、#NEON翻跳火速来袭 | `outputs/women-brand-trend-top10-over50k-xhs-20261020/observations.json` `$.posts[3]`；`tags` 与 `raw` 相符 |
| 10-22 15:57:38 | 保留此前 7 个，另出现 **#谁能拒绝大湾鸡的NEON舞蹈挑战**；共 8 个 | `outputs/neon-workflow-audit-20261022/observations.json` `$[5]`；`visibleAX` 正文标签区，紧接日期与评论总数之前 |

后一次页面显示“编辑于 昨天 15:22 北京”。可说的是：**两次读取之间，同帖可见标签集合发生变化**；不能确定新增标签的具体时刻，也不能断言全部变化均发生在所显示的编辑时刻。当前标签不应被回填到首次发布或较早观察记录。

## 证据索引与边界

[完整机器可读审计](repeated-observations-audit.json) 保留每次 UTC／北京时间、原始文件、JSON 指针、读取范围和缺失值，并在 `tagVersionEvidence` 中保存两次标签版本的必要字段及原文摘录。下列来源路径是溯源标识，统一对应 source-manifest。

进入本目录执行 `python render_timelines.py` 可重建本文，执行 `python render_timelines.py --check` 可检查页面是否过时。[生成脚本](render_timelines.py)只读取同目录审计 JSON，不依赖原始观察文件或本机目录结构。

| 原帖 | 最早完整详情来源 | 最晚完整详情来源 |
|---|---|---|
| JOY京东打工日记 · NEON | `outputs/women-brand-trend-top10-over50k-xhs-20261020/observations.json` `$.posts[3]` | `outputs/brand-tag-keyframes-round6-20261025/session.json` `$.posts[23]` |
| 天猫 · NEON | `outputs/women-official-wide-xhs-20261020/observations.json` `$.notes[1]` | `outputs/brand-tag-keyframes-round6-20261025/session.json` `$.posts[312]` |
| 淘小宝 · NEON | `outputs/brand-tag-keyframes-round6-20261025/session.json` `$.posts[98]` | `outputs/brand-tag-keyframes-round6-20261025/session.json` `$.posts[98]` |
| 淘小宝 · 飞行购物车 | `outputs/brand-trend-chains-20261023/session.json` `$.posts[109]` | `outputs/brand-tag-keyframes-round6-20261025/session.json` `$.posts[99]` |
| 美的Midea · 大水理论 | `outputs/brand-trend-chains-20261023/session.json` `$.posts[118]` | `outputs/brand-tag-keyframes-round6-20261025/session.json` `$.posts[156]` |
| 88VIP · 规矩不能坏 看剧不烧心 | `outputs/women-official-wide-xhs-20261020/observations.json` `$.notes[5]` | `outputs/brand-tag-keyframes-round6-20261025/session.json` `$.posts[32]` |

现有数据已经支持少数同帖的跨日回访，不应概括为“完全没有时间序列”。它尚不是固定间隔、统一帖龄、覆盖全部品牌和趋势的面板；公开赞藏评不是曝光人数、自然流量或因果效果。本页不拟合预测，也不排名最快跟进品牌。
