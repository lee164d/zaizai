# 48账号首屏观察：轻量采集与QA协议

版本：V0.1。范围：原24＋扩展24个固定小红书账号；新的一次主页首屏封面、标题及该屏每帖默认前10条顶层评论观察。只描述账号当前呈现和可见读者反馈，不排名、不找爆款、不追加同类账号、不据此判断初主升。

## 1. 旧资料可复用什么

已检查 `../x-model-v01-2026-10-05/panel-xhs-frozen.json`、`panel-xhs-extension-frozen.json` 及两个 `native-*.json` 的实际结构。

- 两份冻结名单各24项，保留 `slotId/publicId/providerAccountId/sourceCategory/sourceRowOrdinal/selectionHash`；用来固定此次账号身份和访问顺序。
- 两份原生文件各24项，提供 `sourceUrl`、公开ID匹配记录及历史资格说明。URL仅作访问入口，不能证明本次仍可访问或身份/粉丝未变。
- 旧 `posts` 是“至多6条非置顶可见卡”，共282卡；含标题、点赞、URL、部分日期，**没有可证实的首屏视口几何或逐卡封面实际看图记录**。它们不能充当本次首屏或封面证据。
- 旧 `identity.qualificationStatus/reason` 是历史操作性判断；旧 `interpretation`、内容矩阵和评论编码不作本轮单句特征的依据。保留在历史引用中，禁止贴成此次新观察。

本目录新建批次；不追加到旧 `native-observations.json`，不覆写旧raw、冻结名单、282卡或176评论。旧上传包manifest是交付清单，不是新首屏抽样框。

## 2. 最少文件与记录

建议只用一个冻结manifest和一个追加流水，报告由流水重算。

1. `manifest.json`：首次访问前写入并冻结。包括批次ID、协议版本、冻结时间、48个账号及顺序、两份原名单和历史入口文件SHA-256、视口约定、每帖10条顶层位置预算。只选两个小红书名单，不混入抖音24槽或外部横查账号。
2. `observations.jsonl`：每完成一条记录就追加一行完整JSON；四类记录为 `profile_screen`、`post_comments`、`account_summary`、`correction`。不回写已保存行。
3. 可选 `captures/`：实际看图所用的首屏截图；有存档时记录路径和SHA-256。没有持久化截图时保留实际工具图像引用，并明确“仅会话可追溯”，不能假称已有图像档案。

共同字段：`schemaVersion, batchId, eventId, recordType, recordedAt, slotId, attemptId`。`eventId`全批唯一；所有时间是实际观察/保存时间，不从笔记ID解码。重试用新`attemptId`并写`retryOf`与原因；修正用新事件引用旧事件，原事件不删。

### manifest最少字段

```json
{
  "schemaVersion": 1,
  "batchId": "account-presence-2026-10-05-v1",
  "protocolVersion": "QA-0.1",
  "frozenAt": "实际冻结时间ISO",
  "sourceFiles": [{"file": "旧冻结名单路径", "sha256": "实算哈希"}],
  "scope": "48个固定小红书账号；当前主页首屏；每帖默认前10顶层位置",
  "screenRule": "主页页顶稳定后的实际视口，冻结前不滚动作品区",
  "viewport": {"widthCssPx": null, "heightCssPx": null, "zoomPercent": null},
  "accounts": [{"ordinal": 1, "slotId": "XHS-01", "publicId": "公开ID", "historicalProfileUrl": "历史入口", "historicalQualification": "历史状态，仅引用"}]
}
```

示例中的null等待执行者在首个采集前记录真实视口；不能带着未知值宣称已统一视口。不需要额外采集个人联系方式或登录数据。

### profile_screen：每账号先冻结这一屏，再打开任何帖子

记录 `expectedPublicId, actualPublicId, identityMatch, profileUrl, observedAt, status`；当前显示昵称、粉丝、公开自填性别/运营者线索只存页面明确可见值，未见为null。历史qualified不能自动升级为本次通过；任何不符保留原槽。

`screen`记录真实视口宽高、缩放、页面scrollY、加载状态、遮挡情况和`visualEvidenceRef`。主页页顶、默认作品标签、稳定加载后的第一屏就是本账号窗口；不为获得更多卡片滚到网格顶、不改缩放、不拖宽窗口。若登录/浮层遮挡，先按统一方式关闭普通遮挡再冻结，记录这一操作；无法处理则留失败。

`cards[]`按实际视觉顺序（从上到下、同排从左到右）记录：

| 字段 | 最少含义 |
|---|---|
| `screenOrdinal` | 本屏位置，不能沿用旧sourceRowOrdinal |
| `noteId, url` | 此卡实际链接；不靠标题匹配身份 |
| `cardVisibility` | `full / partial / unknown`；实际视口相交的卡包括局部卡，不静默排除 |
| `visibleParts` | 如cover、title、badge；封面/标题缺边分别说明 |
| `pinned` | true/false/null；置顶保留，不视作最新，也不替换成下一张 |
| `titleVisibleRaw` | 实际屏上文字；空标题为""，看不到为null，省略号保留 |
| `titleDomRaw` | 可选，DOM完整字符串另存，不能假称屏上已全文可见 |
| `cover` | `pixelSeen, visualEvidenceRef, observation, confidence, limitation` |
| `likesRaw, dateRaw` | 首屏实际可见则原样存；不可见null，不为补日期搜索 |

**封面必须看实际像素。** 页面截图/工具返回图像可供整屏一次观察；DOM标题、alt、文件名、旧截图、模糊缩略图都不能替代实际看图。未加载图片或只露边角时如实写`pixelSeen=false/partial`与未能辨认，不凭标题填“画面是……”。画面描述只记录可见对象、布局、表情/姿态外观和封面文字，不补视频动作、前因后果、真实性或人的身份。

冻结对象是视口中实际相交的卡，不是DOM已渲染但在屏外的卡。部分卡即使标题缺失也保留位置；链接不可辨认则该卡状态未解决，不能换屏外卡。若整个首屏无作品，保存0卡及实际空态/布局原因；不自动滑动补六张。

### post_comments：依冻结顺序处理所有首屏卡

每帖独立记录 `screenEventId, screenOrdinal, expectedNoteId, actualNoteId, identityMatch, sourceUrl, observedAt, status`。**在读取正文/评论前核对当前详情主帖ID与expectedNoteId**，不能从背景主页或上一帖拿评论。ID不符立即记`wrong_page`并停止该次采集，不绑定内容；可重开同一帖一次，原错误尝试保留。

评论只读该帖的默认顺序。记录 `sortLabelRaw`及`sortVerification`（如`explicit_default / entry_order_unverified`）；无排序标记时不能发明“按热度”。只在评论容器内做达到前10个顶层位置所需的滚动/加载，不打开回复、不查评论者、不看推荐帖、不翻后续图片或完整播放视频。

**预算是前10个顶层位置，不是挑10条有意义的文字。** 本轮请求没有要求剔除作者，因此作者评论、置顶评论、纯表情/图片、重复短句也占一个位置，分别标记；不删掉后再读取第11条补位。需要描述读者时，从这10条中另统计明确非作者记录，分母可能小于10；身份不明另列。若root决定沿用“排作者再取10”旧规则，须在首帖前另冻结版本，不能途中变更。

`comments[]`最少字段：`position, localAuthorAlias, textRaw, dateRaw, likesRaw, replyCountRaw, layer, isAuthor, pinned, mediaState`。`layer`须为`top_level / uncertain`；不能辨认层级的行保留为uncertain且不冒称已读顶层。别名只在本帖本次访问有效；不从昵称/头像推断性别、年龄、职业或同一真实用户。空文本保留""并注明媒体/未读状态。

帖子尾部保存 `topLevelPositionsRecorded, nonAuthorKnownCount, authorKnownCount, authorUnknownCount, stopReason`。不足10时写真实原因：`end_of_visible_list / explicit_no_comments / login_wall / load_failed / layer_uncertain / interrupted`。仅页面明确无评论才记录确认0；访问失败是未知，不等于0。可统一允许同一页面一次加载重试，记录其发生；不因评论少、无趣、失败或标题不合预期改换帖。表头总评论数可能含回复，与已读父评数不必相等。

### account_summary：事实与读者推断分列

每账号只交一个简短特征句，但底层用两个独立字段；有失败也交代缺口，不省略账号。

```json
{
  "recordType": "account_summary",
  "slotId": "固定槽位",
  "screenEventId": "本账号首屏冻结记录",
  "postReadEventIds": ["按本屏顺序的帖子记录"],
  "providerObservation": {"text": "首屏实际上呈现的内容/价值提供方式", "evidenceRefs": ["封面或标题记录ID"]},
  "readerObservation": {"text": "这批评论明确出现的回应；不足则写未知", "evidenceRefs": ["具体评论ID"], "recordsUsed": 0},
  "targetUserInference": {"text": "可能有某种需要的读者，或证据不足", "status": "tentative_or_unknown", "demographics": "unknown", "evidenceRefs": []},
  "oneSentence": "账号在本屏以……呈现……；可见读者回应……，可能对应……需求者（身份未核/证据不足）。",
  "coverage": {"frozenCards": 0, "postAttempts": 0, "resolvedPosts": 0, "unresolvedPosts": 0, "commentRecords": 0}
}
```

这是格式示例，不是预先要求每个账号都能填出目标人群。`recordsUsed=0`且无证据时不得写确定性用户需要。优先用“询问材料来源的读者”“表达童年回忆的留言者”等行为/需要描述；不得由作者女性推成“年轻女性受众”、由猫封面推成“养猫女生”。来自作者、互称或群聊邀请的回应要单列语境，不自动当陌生目标用户。单条强烈评论只能写“有一条”，不能写“粉丝普遍”。

## 3. 不深化、不跳读的执行顺序

固定账号1→48；每个账号先冻结首屏，再按screenOrdinal逐帖读取默认评论，记录小结后才到下个账号。允许在同帖内取得评论所需的操作；不做历史爆款对照、跨账号追加搜索、热点起源调查、完整视频分析或对高赞帖加码。

任何加载失败保留原账号/帖子槽。首次失败允许协议内的同一目标重试；持续失败就记未解决，继续冻结顺序。若总任务被中断，保存已走到的账号/帖子位置，未尝试项显式pending，不能称48账号已完成。

## 4. 最低QA与结案规则

1. manifest恰好48个不同固定slotId/publicId；旧原始输入哈希一致。不得用同名替换、并入外部账号或重排有趣内容。
2. 每账号首屏冻结时间早于其帖评论读取；screenOrdinal唯一连续；纳入数等于实际视口卡数，不恒定写6。
3. 每个封面事实必须有实际图像查看证据或明确未看清；`pixelSeen=false`不得生成肯定的视觉描述。卡图与标题的矛盾保留，不靠模型选择相信一方。
4. 每条帖访问引用本账号已冻结的卡；expected/actual noteId一致才可绑定评论。失败卡原位保留，不从屏外补位。
5. 每次帖访问至多10个顶层位置，位置和别名局部作用域明确；作者/置顶/空白/媒体评论不静默剔除。回复计数不是已读回复。
6. 单句中的账号特征可回到封面/标题，读者反应可回到确切评论；推断明确标tentative，人口属性保持unknown。无评论不编目标用户画像。
7. 汇总分母分开：固定48账号、实际首屏卡数、已尝试帖数、成功取得评论帖数、评论记录数、明确非作者评论数；都不叫全平台人数/市场份额。
8. 48账号逐个完成或记录失败状态、每个冻结帖子有对应尝试、每账号有带覆盖缺口的小结，才称“本轮完成”。内容/读者证据不足可以是完成结果。
9. 新批次与旧282卡/176评论不可直接相加当独立样本：同一帖可能重访、排序及窗口不同；任何跨批比较需另标重复身份、时间和口径，本轮不做。

最终呈现只需48行账号特征表＋可展开的首屏/评论依据和失败清单；不增加情绪排行榜、事件得分或新的研究分支。
