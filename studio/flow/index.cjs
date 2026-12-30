'use strict'

// Each record summarizes a stage. Per-post evidence and the ranking stay in the run.
const required = { required: true }
const field = (key, label, type, hint, extra) => ({
  key, label, type, ...(hint && { hint }), ...extra
})
const text = (key, label, hint, extra) => field(key, label, 'text', hint, extra)
const long = (key, label, hint, extra) => field(key, label, 'long', hint, extra)
const file = (key, label, hint) => field(key, label, 'file', hint)
const url = (key, label, hint) => field(key, label, 'url', hint)
const check = (key, label) => field(key, label, 'bool')
const choice = (key, label, options, hint) => field(key, label, 'choice', hint, { options, ...required })
const count = (key, label, max) => field(key, label, 'number', '', {
  min: 0, ...(max != null && { max }), step: 1, ...required
})
const decimal = (key, label, hint, max) => field(key, label, 'number', hint, {
  min: 0, ...(max != null && { max }), step: 'any'
})
const opening = () => choice('opening', '人猫版首秒', ['成立', '偏弱', '待核'], '偏弱先改开头，待核先补证。')
const result = () => choice('decision', '验收结果', ['通过', '返工', '暂缓', '待核'])
const timing = () => [
  decimal('duration', '总时长（秒）', '本阶段固定为 7 秒。'),
  decimal('cut', '唯一切换点（秒）', '从选段开头起算。只定一次变化的时刻，分镜在短测后定。')
]

const stages = [
  {
    id: 'day', label: '每日开工', group: '搜寻',
    description: '以北京时间固定过去 24 小时的窗口。每天从空候选开始，先在指定页面试读一个真实账号。',
    fields: [
      text('cutoff', '窗口截止时间', '保留日期、时间和时区。', required),
      text('trial', '试读结果', '记录入口、实见内容或受阻原因。读不到时停止派发。', required),
      long('scope', '本轮范围与授权', '中日韩各 60 个入口。记录分步工时预估、依据与授权。初筛后重估。')
    ]
  },
  {
    id: 'scan', label: '三国扫新', group: '搜寻',
    description: '逐一查 180 个主入口及全部已核关联，排除置顶。分记发布时间和读取时间，跨站同作合并。截断、受阻、待判重和未查单列。',
    fields: [
      count('cn', '中国已核入口', 60), count('jp', '日本已核入口', 60), count('kr', '韩国已核入口', 60),
      count('posts', '窗口新帖数'),
      long('gap', '覆盖缺口', '注明市场、入口、断点和原因。未读到的入口保留未知。')
    ]
  },
  {
    id: 'opening', label: '首秒初筛', group: '搜寻',
    description: '遮住账号和数据，静音看首帧、约 0.5 秒及满 1 秒前的原帧。写下下一秒期待，再开声复看。',
    fields: [
      count('reviewed', '已判断作品（含偏弱）'), count('weak', '其中偏弱'), count('pending', '首秒待核'),
      long('notes', '原帧与判断依据', '逐帖留原帧、期待和原声增量。分清熟脸或后段揭晓的作用，偏弱仍可留专项。')
    ]
  },
  {
    id: 'verify', label: '分层验证', group: '搜寻',
    description: '先核本人常态、原作变化的秒点和目标观众的观看理由。四类证据分开记，每项附原帖，缺证据写待核。',
    fields: [
      long('professional', '专业账号相对表现', '写明采样帖龄和前后样本数。同龄实测、异龄原始倍数、增长试算和缺口分列。全量对照本人常态与跨账号采用变化，点赞和倍数不设门槛。', required),
      long('transfer', '中小创作者与 AI 作品', '比较同一瞬间和完成度，保留普通表现、低表现及其他解释。', required),
      long('spread', '近期独立扩散', '区分发帖、音源首见与玩法起量。核同段同玩法，合并同企划与跨站同作。跨日只读存档，缺口标明。', required),
      long('feedback', '目标观众回报', '分列原评、对应动作和推断，注明抽看范围、熟人效应与推广。', required)
    ]
  },
  {
    id: 'rank', label: '三榜排序', group: '搜寻',
    description: '综合、专项、趋势各自排序，跨榜去重。五项缺证据留空，原片未核保留待核。只依据原作和市场，待核榜不解锁下一步。',
    fields: [
      count('s', '综合 S', 5), count('a', '综合 A', 5), count('b', '专项 B', 5),
      count('c', '趋势 C', 3), count('pending', '评级待核'),
      long('notes', '榜单依据与缺口', '附原帧对照、时间线和代表评论。记录观众回应的具体瞬间及待验项。')
    ]
  },
  {
    id: 'kernel', label: '内核对照', group: '适配',
    description: '逐条比较综合榜，先留一种感受的假设。玩法还认得出吗？目标女性能直接受益吗？放进人猫日常自然吗？能聚焦一个瞬间吗？',
    fields: [
      long('comparison', '全榜四问与设计顺序', '逐条附原片、独立改拍、受众反馈、赛道情绪、必留与可改部分及四问依据。四问全过的 S 可多条晋级，市场名次保持不变。'),
      choice('decision', '本轮取舍', ['晋级设计', '全部暂缓', '无 S 不试做', '待核']),
      url('url', '优先设计的原帖', '晋级时填写综合榜原帖链接。'),
      text('line', '一句话内核', '保留哪个熟悉的信号，发生什么变化，观众当下得到什么。'),
      long('reason', '取舍理由', '回报和焦点接近时，再看 AI 增益与自然选品空间。')
    ]
  },
  {
    id: 'beat', label: '选曲定段', group: '适配',
    description: '保留今天的玩法识别点。对照原声和全球近十年（含今天）的 BGM，新歌证据齐全当天可选。千赞仅影响先看谁。独立跟拍爆帖不足两条或未实听时，保存待核。',
    fields: [
      long('fit', '热点为什么配这段', '对照原声和备选。换歌若破坏口型、动作或声音机关，保留原版。历史样本说明今天仍适合的理由。'),
      text('version', '曲名、具体版本与来源', '区分原版、翻唱、变速和重新走红。歌名或同声编号不能代替听辨。'),
      url('source', '传播数据来源', '榜单、同声页或可复核的公开报道。'),
      long('reach', '传播表现与时间', '写平台、数值、指标与采样时间，区分版本首见、起量及玩法跟进时间。'),
      ...['A', 'B'].flatMap(k => [
        url('post' + k, '独立跟拍 ' + k + ' 原帖', '仅贴原帖，去掉登录凭证。原唱、所属团队、同次联动与搬运不重复计。'),
        text('creator' + k, '创作者 ' + k, '以独立制作方标识。同一人多站只算一次。'),
        long('evidence' + k, '跟拍 ' + k + ' 表现依据', '平台、采样时点、帖龄、指标和实值。与本人同平台同龄常态比较，缺可比数据写增量未知。')
      ]),
      check('verified', '已核近十年范围、传播数据、两位独立创作者的突出表现与跟拍所用版本和片段'),
      text('feeling', '唯一观众感受', '只写一句观众自己的话。期待和兑现可以变化，最后指向同一感受。'),
      long('feedback', '反馈与反例', '附原评及出处、我们的推断和可能推翻它的解释。'),
      decimal('start', '原音源起点（秒）', '从所选版本开头起算。'),
      decimal('end', '原音源终点（秒）', '终点减起点恰好七秒。'),
      choice('mode', '拆拍方式', ['乐句八拍', '念白重音', '声音事件', '待核']),
      ...timing(),
      file('file', '七秒音画对照', '使用有权使用的选段。逐拍工具的零点是片段起点，原帧和帧率另留证。'),
      long('beats', '实听逐拍表', '片内秒点｜实际听见的变化｜动作与观众期待。按实听标记关键时刻。保留弱起和停顿，推断单列。'),
      long('arc', '情绪弧', '第一声引出的期待 → 转折 → 兑现 → 留多久看清。'),
      text('reaction', '观众必须看见的一个反应', '在第几秒，从谁的视角先看哪里，谁有何反应，晚半秒会错过什么？'),
      check('heard', '已实际听辨这七秒，核过版本、起止、声音转折与原片时间线')
    ]
  },
  {
    id: 'design', label: '运镜短测', group: '适配',
    description: '让第七步的反应被看清。先验首帧，再按图只试最难的半秒、一秒或三秒。同声、同动作、同时长，仅改机位。固定机位更清楚就用固定。',
    fields: [
      text('point', '唯一主看点', '让观众先看哪里，再看到什么？弱化它会失去什么？', required),
      long('sketch', '首秒草图说明', '第一眼感到什么？常规实拍难给什么？明知是 AI 还想看什么？'),
      opening(),
      file('file', '运镜图与首秒草图', '标明时码、视线、景别、走线、遮挡、速度变化与停留。每次起动和收稳都有理由。'),
      long('path', '为何这样移动或停住', '对照实听转折，写出每次起停怎样让反应更早或更清楚。避免无目的晃动。'),
      file('trial', '固定与设计机位短测对照', '先画图再做最难片段。可引用并排对照，或同时收录两版的对照页。'),
      long('comparison', '无提示观察与取舍', '先问首秒看到什么、最后记住什么。分列内部判断、真实反馈和误读，无观众反馈写待验。'),
      field('camera', '采用机位', 'choice', '对照未做完请保存待核。', { options: ['固定机位', '设计机位', '待核'] }),
      long('gain', '常规拍法与增强成本', '估计可见增益与含返工、合成的成本。可以不用增强。'),
      long('scene', '旧版趣音画记录', '本轮在下一步确定分镜与趣音画。', { legacy: true })
    ]
  },
  {
    id: 'look', label: '分镜与造型', group: '适配',
    description: '按选定机位展开完整分镜与一次切换。趣、音、画共用同一感受。选品缺证可走内容优先。',
    fields: [
      long('story', '完整分镜与趣音画', '按时码安排结构和剪辑，一种玩法、一轨自制音效、一种调色。说明各自怎样放大同一感受。'),
      long('states', '前后造型与取舍', '哪一件增强揭晓？写下舍弃的干扰和对情绪弧的调整。'),
      long('demand', '目标女性需求变化', '附市场、日期、原链和口径，对照当期和前一可比时段的搜索、讨论或收藏。'),
      long('supply', '品牌、厂商上新', '列出多家来源与日期，标明推广和缺口。'),
      long('adoption', '服饰博主独立采用', '多位超 10 万粉博主的原帖、相对表现与问款反馈。'),
      text('product', '具体商品实物核验', '涉及商品时核对版型、材质和颜色。AI 示意不能证明试穿。'),
      choice('decision', '选品结论', ['商业优先', '内容优先', '暂缓', '待核'])
    ]
  },
  {
    id: 'demo', label: '七秒小样', group: '制作',
    description: '按图做完整七秒 CODE。已核选段保持原速，另加一轨自制音效。短测不代替全片。只记得特效时回看内核。',
    fields: [
      text('method', '小样形式与单一变量', '先不解释，看哪一刻的感受变强。'),
      file('file', '完整七秒 CODE'),
      decimal('duration', '实测片长（秒）', '完整小样固定七秒。'),
      check('mix', '已对齐第七步选段，原速另加一轨自制音效'),
      long('comparison', '常规版与增强版', '记录无提示反馈、误读、含返工的实测成本与取舍。未对照写待验。'),
      check('anticipation', '配选定片段仍想等到那一拍'),
      check('still', '静音截帧仍有生活美感'),
      check('focus', '弱化主看点会削弱观看理由'),
      result()
    ]
  },
  {
    id: 'frames', label: '即梦交付包', group: '制作',
    description: '一条纯白模运镜视频＋多张完成态写实关键帧原图。按同版时间线逐张对齐，核女主和在在定稿。保存只记录交付，不触发生成。',
    fields: [
      file('proxy', '纯白模运镜视频', '只保留体块、机位、速度、动作与遮挡。无写实材质、文字或辅助线。'),
      long('shots', '完成态写实关键帧原图', '从 0 秒起，每行填 秒数 | 独立图片路径或入库引用。按顺序列全首尾、切换前后及关键视角，至少两张不同原图。'),
      long('prompt', '分工与时码提示词', '逐张引用。白模只给运动和空间，所有外观与中间帧按写实原图。标出各秒点动作、单次切换及收稳。'),
      file('file', '内部对照图（可选）', '拼图仅供复核，不能替代独立原图。'),
      check('matched', '已逐项打开核对纯白模与写实成图，画幅、时码、景别、方向和遮挡一致'),
      long('continuity', '角色与动作连续性', '核人猫视线、支撑点、重心和方向，追踪四肢、落爪和尾根。缺支撑动作时改景别或补帧。'),
      opening(),
      result()
    ]
  },
  {
    id: 'generate', label: '即梦生成', group: '制作',
    description: '仅按授权提交上一版已验收的纯白模和多张写实成图。交付通过不代表回片通过，失败保留原件。',
    fields: [
      long('prompt', '实际提交版本与提示词', '记录白模、各张成图实际引用顺序与时码。可注明沿用第 11 步的版本。'),
      text('usage', '授权范围与实际消耗', '注明尝试次数、可用片段数、积分和耗时。未知留待核。'),
      file('file', '可用片段'),
      long('continuity', '逐帧验收与返工', '按同一时码对照原图、白模与回片，核首秒、支撑、遮挡、切换、速度、白模残留及角色和背景漂移。'),
      result()
    ]
  },
  {
    id: 'edit', label: '剪映成片', group: '制作',
    description: '保留独立原速音轨。分轨保存自制音效，统一调色。先接动作阶段、方向和落脚，再对齐拍点。缺动作补段，保留原件与上一版。',
    fields: [
      ...timing(),
      long('timeline', '同拍对照与改动', '对照原作、预演、回片和成片，记录首帧误读、漏拍、穿帮及处理。'),
      file('file', '成片'),
      check('matched', '选段原速、音效一轨、一次切换、动作连续'),
      result()
    ]
  },
  {
    id: 'publish', label: '发布核验', group: '发布',
    description: '只登记已获授权的实际发布结果。先核音乐、素材及披露，未发布可暂缓。此处保存记录不会向平台发送内容。',
    fields: [
      long('copy', '平台、账号与文案', '记录发布版本。涉及商品时据实说明。'),
      check('approved', '本次发布已获授权'),
      check('rights', '已核音乐和素材使用权'),
      check('ai', '已核 AI 标识'),
      check('disclosure', '已核商业披露或确认不适用'),
      choice('decision', '实际状态', ['已发布', '暂缓', '待核']),
      url('url', '发布原帖'),
      text('time', '发布时间', '保留日期、时间和时区。')
    ]
  },
  {
    id: 'review', label: '等时复盘', group: '发布',
    description: '只比较本号相近片长、发布后相同时长的作品。缺可比数据记待验，未知指标留空。下次只改一处。',
    fields: [
      decimal('hours', '发布后经过（小时）'),
      long('cohort', '同条件对照', '列对照帖、片长、读取时间及同口径指标。记录差异或缺口。'),
      decimal('retention', '早期留存率（%）', '注明平台提供的秒点。', 100),
      decimal('completion', '完播率（%）', '', 100),
      decimal('saveRate', '收藏率（%）', '在对照中注明分母。', 100),
      long('feedback', '评论与预设看点', '观众记住的是感受还是技巧？区分自发反应、内部判断与实测数据，另留误读、熟脸及粉丝效应。'),
      text('change', '下一次只改一处'),
      choice('decision', '复盘结论', ['已对照', '待验'])
    ]
  }
]

module.exports = { stages, validate: require('./validate.cjs')(stages) }
