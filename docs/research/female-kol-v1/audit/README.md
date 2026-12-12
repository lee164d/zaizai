# 女性 KOL V1｜61 条目标站作品

[逐帖证据表](KOL_EVIDENCE.csv) · [重建脚本](audit_roster.py) · [原始名录](https://github.com/lee164d/zaizai/blob/4ffe9e881ad2b3aebc77ec5d328f89bdd8a8163a/docs/research/female-kol-v1/KOL_ROSTER.md) · [入选规则](https://github.com/lee164d/zaizai/blob/4ffe9e881ad2b3aebc77ec5d328f89bdd8a8163a/docs/research/female-kol-v1/README.md#L11-L24)

**只有 14 位作者的 26 条作品明示全片时长。** 最短 9.3 秒，中位 34.7 秒，14 条超过 30 秒。未见明示符合[三帧试作的 5–9 秒](https://github.com/lee164d/zaizai/blob/4ffe9e881ad2b3aebc77ec5d328f89bdd8a8163a/docs/production/VIDEO_WORKFLOW.md#L7)的作品。仍有 32 条待核，无法由此断定整份名录都没有合适短片。复看长片时另记动作起止，剪掉前文后再测能否看懂。

| 名录分组 | 作品 | 明示秒数 | 其中短于 15 秒 | 其中 5–9 秒 | 待核 | 轮播 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 中国 · 小红书 | 21 | 5 | 5 | 0 | 16 | 0 |
| 日本 · Instagram | 20 | 9 | 2 | 0 | 8 | 3 |
| 韩国 · Instagram | 20 | 12 | 3 | 0 | 8 | 0 |
| 共 30 位 | 61 | 26 | 10 | 0 | 32 | 3 |

## 可以直接回看的十条

借用 V1 的 TikTok 入口长度作比较，严格短于 15 秒。目标站核的是本人及持续创作，允许长片和轮播。下列秒数只取 2026-12-04 定档文字，未重新量片。

- 小红书　[01a 十年罢了 · 11](https://www.xiaohongshu.com/explore/6b0fe706000000002803bf19)　[01b 朋友挑战 · 13](https://www.xiaohongshu.com/explore/6b0acb33000000002301372d)　[02a 四目相对 · 9.3](https://www.xiaohongshu.com/explore/6b098451000000001802ac50)　[03a Everyday Everynight · 10](https://www.xiaohongshu.com/explore/6b0bef1c000000002b005cce)　[03b 怎么办呀 · 11.3](https://www.xiaohongshu.com/explore/6b114416000000000901a7db)
- 日本　[15b 朋友扮执事 · 11.2](https://www.instagram.com/p/DgSBybUxgBK/)　[19a 全家观赛 · 10.1](https://www.instagram.com/p/DgY_WDNSmKe/)
- 韩国　[27a 父女误会 · 14](https://www.instagram.com/p/DgbCvCiSEqb/)　[27b 模仿游戏 · 14.2](https://www.instagram.com/p/DgYhZmvSM5y/)　[30b 后脚轻跺 · 11](https://www.instagram.com/p/DgV8rOWy0sK/)

## 如何读证据

- 取主名录每位的作品链接，按平台与作品 ID 查重。a、b、c 沿链接顺序。57 条新增，11、12 号沿用 4 条。制作事件归属沿用原判断。未逐帧比对不同链接是否同素材。
- 7 天筛选窗口与名录定档日分开。4 条只写月日，其余 57 条保留相对时间，不倒推发布日期。赞数保留展示精度，未计评论赞。小红书用主页路径 ID，Instagram 用账号名。分组依原名录，[27 号](https://github.com/lee164d/zaizai/blob/4ffe9e881ad2b3aebc77ec5d328f89bdd8a8163a/docs/research/female-kol-v1/KOL_ROSTER.md#L71)在墨西哥生活，不能据分组推断观众所在地。
- 时长空白分为轮播 3 条及待核 32 条。后者含 06a、06b 两条明称视频，11a、12a 两条 Reel，其余 28 条未细分。单凭 Instagram 的 `/p/` 或小红书的 `/explore/` 路径不猜媒介。
- “可试动作”和“迁移限制”是编辑判断。按[在在的行为边界](https://github.com/lee164d/zaizai/blob/4ffe9e881ad2b3aebc77ec5d328f89bdd8a8163a/CHARACTER_BIBLE.md#L116-L143)，[02b](https://www.xiaohongshu.com/explore/6b0d72c8000000002b01832d)可借被记住的感受，30b 可借动物的小动作。二者拼在一起能否让人看懂猫帮了什么、她怎样接手，仍待验证。

## 离线复核

在本目录运行 Python 3.8 或以上版本。脚本向上查找仓库中的 V1 文件，可加 `--source 路径` 指定[固定版原文](https://github.com/lee164d/zaizai/blob/4ffe9e881ad2b3aebc77ec5d328f89bdd8a8163a/docs/research/female-kol-v1/KOL_ROSTER.md)。SHA-256 不符即停止。去掉 `--check` 重建 UTF-8 BOM 表。

```sh
python3 audit_roster.py --check
```

检验覆盖主页前后两处一致、61 个唯一作品、26 项手工读数与自动提取一致、5 和 9 含端点、15 秒排除、CSV 字段逐一复算。特别检查 02 号三条只给首条填 9.3 秒、15 号重复提及的 11.2 秒只计一次、19b 和 20 两条均为轮播、20 号 TikTok 的 11 秒与 30 号作者日记排除。
