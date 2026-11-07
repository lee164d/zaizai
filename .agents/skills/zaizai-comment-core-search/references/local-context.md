# 本项目路由与历史边界

恢复时读相关项，不把本文件当实时库存或本轮计数。

## 文件路由

项目：`C:/Users/点点/Documents/Codex/2026-09-14/new-chat-3`

- 当前配置：`outputs/xhs-new-kol-scan-20261027/search-current.json`
- 正式账本：同目录 `scan-ledger-20261027.json`
- 连续性说明：同目录 `continuation-current-20261027.md`
- 评论证据库：同目录 `comment-core-library.json` 与 `COMMENT_CORE_LIBRARY.md`
- 当前执行协议：`outputs/minimal-v3-20261031/MARKET_RESEARCH.md`
- 当前结果卡：`outputs/minimal-v3-20261031/docs/production/TEST_CARD.md`
- 每窗session、节点与证据：当前配置指向的run，不能照抄旧默认目录。

修改规则按用户最新明确校准更新活跃文件与指纹；旧snapshot不覆盖。执行者的适配解释标为待测，不冒用户逐项确认。

读取回执脚本只处理本地文件，不操作浏览器：

```text
node <Skill绝对路径>/scripts/preflight.cjs inspect --config <当前配置绝对路径>
node <Skill绝对路径>/scripts/preflight.cjs ack --config <当前配置绝对路径> --understanding <本轮理解JSON> --receipt <outputs内receipt文件.json> --invocation <本次启动或恢复唯一标识>
node <Skill绝对路径>/scripts/preflight.cjs verify --config <当前配置绝对路径> --receipt <同一回执> --invocation <同一标识>
```

本轮理解JSON填写 `full_skill_read:true`、实际inspect的 `fingerprint`、正文末尾 `end_marker`，以及五段实际理解：`root_and_audience`、`effective_gates`、`comment_promotion`、`like_scope`、`window_and_next_step`。不是复制占位。Skill／配置／活跃协议更新后旧回执失效；新一次恢复用新标识再读。脚本不能判断文字是否真正理解，也不能证明下一步遵守。

优先用本Skill的只读 `scripts/check-source.cjs --ledger <账本绝对路径> --id <实际完整ID> --term <作者或核心别名>`；`--term`可重复，只有截断就用`--prefix`，拿全ID再补核。它分开返回正式source_ids、源键及仅提及，精确ID保留大小写。源键单独命中须查记录，不能把未开候选当已看。

旧 `check-dedup-20261106.cjs` 的JSON全文命中也包含节点提及和未开卡，只能作提示，不能按命中数直接跳过。短词／音名命中比实际含义，不全跳同字。`commit-node-cycles-20261106.cjs` 提交时传当前run目录名，默认是旧窗，不能误用。MD标记已提交后不自动重写旧节点正文；修订另记，勿声称旧MD已变。

## 用户校准的优先顺序

1. 国内共鸣、每步类人操作后中文观察与每轮速览持续有效。
2. 用户指定厉娜根，不因旧父／明星名自动跳；不扩原人物真假关系或争执。
3. 女性KOL方向保留；用户后来取消5千—10万粉丝门，改原帖实际点赞严格超过1000。粉丝只作背景，未知性别不假定。
4. 热帖前30评论与讨论产生爆点，跨不相关爆文共同讨论晋级三帧；先入库、点赞回溯，是目前核心，不被旧同视觉模板链覆盖。
5. 用户要求先一小时官方＋社交最佳实践研究深创Skill，随后实际新八小时；老窗不续算，新窗口起止取当前session。

用户既有拒绝的纯营销、家庭争执、金融擦鞋等社会题不继续扩。指定厉娜可看女性创作者怎样再用，不调查原人物真假关系或争执；独立KPOP／技法不一概排除，但熟脸／真实技巧的回报不能偷换成普通猫动作。

## 旧反馈保持范围

- 旧六图c768／777／782／788／797／804约60分，c1021CRAFT01审美认可，杯狮子整片总体合格，均只限原范围。杯狮子关键内核来自用户，不能倒写自动找到成熟模板。
- c1430人类版在在用户明确奇怪／一眼不懂，BASE3后停，不恢复CRAFT或深修。
- c1453毛围脖、c1488巨糖纸、c1553蘑菇、c1579已报告；未新验收不回修／反复重发。整体“偏离”反馈不自动当某组明确拒绝。
- 咖啡用户个人挺满意，只该项目反馈，不扩成市场通过或所有新作通过。KF03／04外侧正坐直视前方认可；用户视频已生成剪映编辑，最后已知导出未成功。当前保留工程，不擅自恢复制作。
- 旧GIF报告与11月7日能力核查已完成；旧1PNG不是GIF。当前签名无gif等参数，不推后端模型或账号权限。历史结果不能保证未来版本，但无新请求不重复同一探测。
- 旧窗口、旧超时、旧Namu拒绝与已结束审批阻塞保留历史，不当本窗实时故障。窗口设定不等全部时间浏览成功。

## 续作调度

只管理当前V3续作，weekly前沿任务不动。旧Nov6已删续作不复活。用户要求新八小时后以实际开工时间固定截止；普通校准不重置。当前主线程推进时心跳不再启动另一份。

截止后只审计、结束、关已核自有页、核用户库存、删除本续作，不继续新搜索。自动化是恢复入口，不是“已经浏览八小时”的证据。
