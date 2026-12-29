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
  decimal('duration', '总时长（秒）', '目标 7～15 秒。'),
  decimal('cut', '唯一切换点（秒）', '从本片开头起算，保留小数。')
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
      long('spread', '近期独立扩散', '核同段原声和同玩法，合并同企划与跨站同作。分列跨题频率、参与时点和个人表现。', required),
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
    description: '逐条比较综合榜。玩法还认得出吗？目标女性能直接受益吗？放进人猫日常自然吗？能聚焦一个瞬间吗？',
    fields: [
      long('comparison', '全榜四问与设计顺序', '逐条附原片、独立改拍、受众反馈、赛道情绪、必留与可改部分及四问依据。四问全过的 S 可多条晋级，市场名次保持不变。'),
      choice('decision', '本轮取舍', ['晋级设计', '全部暂缓', '无 S 不试做', '待核']),
      url('url', '优先设计的原帖', '晋级时填写综合榜原帖链接。'),
      text('line', '一句话内核', '保留哪个熟悉的信号，发生什么变化，观众当下得到什么。'),
      long('reason', '取舍理由', '回报和焦点接近时，再看 AI 增益与自然选品空间。')
    ]
  },
  {
    id: 'design', label: '单点设计', group: '适配',
    description: '只保留一个值得重看、收藏或分享的瞬间。女主和在在可以安静在场。先验人猫版开头。',
    fields: [
      text('point', '唯一主看点', '谁在第几秒做什么？弱化它会失去什么？', required),
      long('scene', '趣、音、画', '保留玩法识别点。写一种新玩法、一轨自制音效、一种调色。标出主项与共同揭晓点。'),
      long('sketch', '首秒草图说明', '第一眼感到什么？常规实拍难给什么？明知是 AI 还想看什么？标出兑现拍位。'),
      file('file', '人猫首秒草图'),
      opening(),
      long('gain', '常规拍法与增强方案', '记录实拍限制、AI 或后期可见的增益，估算含返工与合成的时间和费用。可保留简单拍法。')
    ]
  },
  {
    id: 'beat', label: '原曲逐拍', group: '适配',
    description: '实听对应版本，逐帧对照原片和独立改拍。保留弱起、半拍、停顿和惯性，围绕一次切换写情绪弧。',
    fields: [
      text('version', '原声版本与截取区间', '署名、来源、起止点和可核帧率。版本或帧率不明时写待核。'),
      file('file', '原帧与拍点对照'),
      choice('mode', '拆拍方式', ['乐句八拍', '念白重音', '待核']),
      ...timing(),
      long('beats', '逐拍表', '每行写秒点或帧号、声音变化、动作表情与机位、观众期待和兑现拍。'),
      long('arc', '情绪弧', '首秒期待 → 递进细节 → 同拍兑现 → 留多久看清。')
    ]
  },
  {
    id: 'look', label: '服饰选品', group: '适配',
    description: '根据切换前后状态选服饰与饰品，再用当季证据修正情绪弧。缺少选品证据时可走内容优先。',
    fields: [
      long('states', '前后造型与取舍', '哪一件增强揭晓？写下舍弃的干扰和对情绪弧的调整。'),
      long('demand', '目标女性需求变化', '附市场、日期、原链和口径，对照当期和前一可比时段的搜索、讨论或收藏。'),
      long('supply', '品牌、厂商上新', '列出多家来源与日期，标明推广和缺口。'),
      long('adoption', '服饰博主独立采用', '多位超 10 万粉博主的原帖、相对表现与问款反馈。'),
      text('product', '具体商品实物核验', '涉及商品时核对版型、材质和颜色。AI 示意不能证明试穿。'),
      choice('decision', '选品结论', ['商业优先', '内容优先', '暂缓', '待核'])
    ]
  },
  {
    id: 'demo', label: '原声小样', group: '制作',
    description: '火柴人、半写实 CODE 仅供内部判断。先画运镜图再试最难的一段，回到完整原声小样验收。固定原曲、动作与切点，只改一处。只剩特效吸引人就回看内核。',
    fields: [
      text('method', '小样形式与单一变量', '先不解释，看哪一刻的感受变强。'),
      file('file', '配原声的小样'),
      long('comparison', '常规版与增强版', '记录无提示反馈、误读、含返工的实测成本与取舍。未对照写待验。'),
      check('anticipation', '听原曲仍想等到那一拍'),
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
      check('matched', '原曲原速、一次切换、动作连续'),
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
      long('feedback', '评论与预设看点', '记录自发提到的瞬间、误读与其他解释。熟脸和粉丝效应单列。'),
      text('change', '下一次只改一处'),
      choice('decision', '复盘结论', ['已对照', '待验'])
    ]
  }
]

module.exports = { stages, validate: require('./validate.cjs')(stages) }
