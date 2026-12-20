# 在在每日流程

每天按[专业库 V1](../pool/v1.json)扫中日韩各 60 个入口。过去 24 小时只扫一次，按发布时间取左开右闭区间，另存实际读取时间。每日从空候选开始。参考[逐席审查](../../outputs/expansion-1219/audit-3/README.md)分配复核精力，沿用[制作流程](../../README.md)和[角色定稿要求](../../CHARACTER_BIBLE.md)。

## 每轮资料

|环节|资料及记录方式|
|---|---|
|开工、扫新|轮次目录的 `search-current.json` 固定窗口，`coverage.json` 列入口和分组，`agents.ndjson` 留任务实报。`w组号.json` 按入口记 `id/status/at/boundary/reason/posts`。只统计有核查依据的已核入口，另报受阻、截断、待核和未查。|
|首秒、分层、三榜|原帖记录留 `url/time/opening/review`。先静音看三帧，再听声。本人表现、迁移、扩散、观众回报分别留证。按[轮次读取规则](../bridge/index.cjs)排除置顶和窗外帖，时间不明保留待核。[分榜规则](../../tools/rank.cjs)限定综合 S/A 合计 5 条、专项 B 5 条、趋势 C 3 条。|
|内核、单点、逐拍、选品|对综合榜逐条按原帖 URL 留 `line`、四个 `checks`、`reason` 和 `priority`，与 `kernels.json` 一致。四问按玩法、女性回报、人猫日常和单点顺序填真、假或未知。仅四问全过的 S 可给正整数顺序。无 S 可在这里收尾。|
|小样、关键帧、即梦、剪映|单独复核人猫首秒。原声小样记录三项验收和单变量对照。逐帧核身份、支撑与方向。记录生成消耗和成片切点。文件字段各引用一份物料，可用一张图并排对照多帧。|
|发布、复盘|登记授权、权利与披露核验，发布后保留原帖与时间。与本号相近片长、相同发布时长的作品比完播和收藏率，保留评论原话和下一处修改。没有可比数据选「待验」。|

例如[吴九十的历史记录](../../outputs/expansion-1219/responses.json)里，十条可见留言同时提到风格、发型和跨平台流量。分层验证应保留其他解释，仅凭这条摘记无法判定哪一秒带来回报。历史样例不进入每日候选。

## 接入和测试

在项目根目录用 Node 24 加载 `studio/flow/index.cjs`。按 `stages` 顺序渲染表单，`validate` 接收**单步**记录，返回中文提示数组。空数组表示该记录的格式和条件字段相符。「待核」「返工」「暂缓」都能如实保存。推进步骤、候选证据核实和外部操作授权由调用方另行判断。

```js
const { stages, validate } = require('./studio/flow/index.cjs')
const kernel = stages.find(stage => stage.id === 'kernel')
validate(kernel.id, { decision: '无 S 不试做' }) // []
validate('rank', { s: 2, a: 4, b: 0, c: 0, pending: 1 }) // 综合榜超出 5 条
```

数字可用数值或十进制字符串。百分比填 0～100，未知留空，真实零值填 0。勾选框用布尔值，文件和链接各用一个字符串。模块不读取文件、不访问外网、不提交任务、不发布。

运行 `node --test studio/flow/flow.test.cjs` 检查 15 个步骤及分支。
