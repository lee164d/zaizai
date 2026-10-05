'use strict';
const Core = require('./paths.cjs').Core;
const clone = v => JSON.parse(JSON.stringify(v));
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const assert = (ok, message) => { if (!ok) throw new Error('Native observations: ' + message); };
const statusLabel = { qualified: '操作性入组：公开自填女性＋个人创作者（非实名/受众确认）', uncertain: '创作者入组资格不明', excluded: '创作者入组资格记录为排除' };
const countText = n => n == null ? '未记录' : String(n);
const sourceUrl = obs => typeof obs.sourceUrl === 'string' ? obs.sourceUrl : null;

function validateNative(input, data) {
  assert(object(input) && input.schemaVersion === 1 && Array.isArray(input.observations), 'expected {schemaVersion:1, observations:[...]}');
  const ids = new Set();
  return input.observations.map(obs => {
    assert(object(obs), 'observation must be an object');
    for (const key of ['id', 'slotId', 'platform', 'publicId', 'observedAt']) assert(typeof obs[key] === 'string' && obs[key].trim(), key + ' missing');
    assert(!ids.has(obs.id), 'duplicate id ' + obs.id); ids.add(obs.id);
    assert(Number.isFinite(Date.parse(obs.observedAt)), obs.id + ': invalid observedAt');
    assert(obs.sourceUrl == null || Boolean(Core.safeUrl(obs.sourceUrl)), obs.id + ': sourceUrl must be http(s) without credentials');
    assert(Array.isArray(obs.posts), obs.id + ': posts must be an array, including when empty');
    assert(obs.identity === null || object(obs.identity), obs.id + ': identity must be object or null');
    assert(obs.failure == null || object(obs.failure), obs.id + ': failure must be object');
    assert(!obs.failure || obs.posts.length === 0, obs.id + ': failed access cannot also claim read post cards');
    if (obs.identity) {
      assert(typeof obs.identity.publicIdMatched === 'boolean', obs.id + ': explicit publicIdMatched required');
      assert(['uncertain', 'qualified', 'excluded'].includes(obs.identity.qualificationStatus), obs.id + ': unknown qualificationStatus');
    }
    if (!obs.failure) assert(object(obs.coverage), obs.id + ': non-failure coverage missing');
    if (obs.coverage) for (const key of ['nonPinnedPosts', 'publishedDatesRead', 'commentsRead']) {
      const n = obs.coverage[key]; assert(n == null || Number.isInteger(n) && n >= 0, obs.id + ': invalid coverage.' + key);
    }
    const ordinals = new Set();
    for (const p of obs.posts) {
      assert(object(p) && Number.isInteger(p.sourceRowOrdinal) && p.sourceRowOrdinal > 0, obs.id + ': valid post sourceRowOrdinal required');
      assert(!ordinals.has(p.sourceRowOrdinal), obs.id + ': duplicate post sourceRowOrdinal'); ordinals.add(p.sourceRowOrdinal);
      assert(p.url == null || Boolean(Core.safeUrl(p.url)), obs.id + ': post url must be http(s) without credentials');
      assert(typeof p.title === 'string', obs.id + ': post title must be a string');
      assert(p.pinned == null || typeof p.pinned === 'boolean', obs.id + ': pinned must be boolean or absent');
    }
    if (obs.coverage?.nonPinnedPosts != null) assert(obs.coverage.nonPinnedPosts === obs.posts.filter(p => p.pinned === false).length,
      obs.id + ': nonPinnedPosts differs from explicitly non-pinned records; unknown pinned state is not false');
    const account = data.accounts.find(a => a.platform === obs.platform && a.publicId === obs.publicId);
    assert(account, obs.id + ': account is not in the valid supplier pool');
    const membership = account.panelMembership?.find(m => m.slotId === obs.slotId);
    assert(membership, obs.id + ': slotId does not match platform/publicId');
    assert(Date.parse(obs.observedAt) >= Date.parse(membership.frozenAt), obs.id + ': observation predates frozen panel');
    return { obs, account, membership };
  });
}

function applyNativeObservations(data, input) {
  const checked = validateNative(input, data);
  // The complete input is retained separately from derived classifications and UI projection.
  data.nativeSource = clone(input);
  const sorted = checked.slice().sort((a, b) => Date.parse(a.obs.observedAt) - Date.parse(b.obs.observedAt) || a.obs.id.localeCompare(b.obs.id));
  for (const { obs, account, membership } of sorted) {
    const sourceId = 'native-source:' + obs.id;
    const failed = Boolean(obs.failure);
    const profileEvidenceId = 'native:' + obs.id;
    const scope = failed ? '访问尝试失败；未读取主页作品或评论。'
      : '仅' + (obs.coverage.kind || '已记录局部范围') + '；明确非置顶卡片' + countText(obs.coverage.nonPinnedPosts) +
        '条；已读发布日期' + countText(obs.coverage.publishedDatesRead) + '条；已读评论' + countText(obs.coverage.commentsRead) +
        '条。卡片标题/点赞不是完整观看；本适配器不因detail字段自动升级为完整作品证据。';
    data.sources.push({ id: sourceId, title: obs.slotId + ' 原平台读取 ' + obs.id,
      url: sourceUrl(obs), date: obs.observedAt, note: scope });
    data.evidence.push({ id: profileEvidenceId, platform: obs.platform, accountId: account.uid,
      type: failed ? 'access_attempt' : 'profile_cards', kind: 'observation',
      title: obs.slotId + (failed ? '｜访问失败' : '｜主页与卡片局部读取'),
      status: failed ? 'inaccessible' : 'reading_insufficient', scopeLimited: true,
      url: sourceUrl(obs), sourceRef: sourceId, observedAt: obs.observedAt, publishedAt: null,
      text: failed ? Core.text(obs.failure) : '主页名称：' + (obs.identity?.name ?? '未记录') +
        '；主页粉丝显示：' + (obs.identity?.followersRaw ?? '未记录') +
        '；公开ID核对记录：' + (obs.identity?.publicIdMatched === true ? '匹配' : obs.identity?.publicIdMatched === false ? '不匹配' : '未记录') +
        '；读取范围：' + Core.text(obs.coverage),
      scope, interpretation: obs.interpretation ?? null,
      qualificationAssessment: obs.identity ? { status: obs.identity.qualificationStatus, reason: obs.identity.reason ?? null,
        scope: '研究者的创作者准入判断，不是平台原文或受众结论' } : null,
      identityMatched: obs.identity?.publicIdMatched ?? null,
      rawObservation: clone(obs)
    });
    for (const p of obs.posts) data.evidence.push({
      id: profileEvidenceId + ':card-' + p.sourceRowOrdinal, platform: obs.platform, accountId: account.uid,
      type: 'post_card', kind: 'observation', title: p.title || '无标题卡片',
      status: 'reading_insufficient', scopeLimited: true, sourceRef: sourceId,
      url: p.url || null, observedAt: obs.observedAt, publishedAt: null,
      publishedAtRaw: p.publishedAtRaw ?? null,
      text: '主页卡片标题：' + p.title + '；显示点赞：' + (p.likesRaw ?? '未记录') +
        '；置顶状态：' + (p.pinned === true ? '是' : p.pinned === false ? '否' : '未知') +
        '；发布日期原文：' + (p.publishedAtRaw ?? '未读取'),
      scope: '从' + obs.slotId + '主页读取的第' + p.sourceRowOrdinal + '张卡片；非完整观看，不能据此还原视频动作、音频或评论机制。',
      identityMatched: obs.identity?.publicIdMatched ?? null,
      sourceRowOrdinal: p.sourceRowOrdinal, noteId: p.noteId ?? null, likesRaw: p.likesRaw ?? null,
      rawPost: clone(p), parentEvidenceId: profileEvidenceId,
      interpretation: null
    });
    const observationRef = { id: obs.id, slotId: obs.slotId, observedAt: obs.observedAt,
      sourceUrl: sourceUrl(obs), evidenceRef: profileEvidenceId,
      coverage: clone(obs.coverage || null), identity: clone(obs.identity), failure: clone(obs.failure || null) };
    account.nativeObservationRefs = [...(account.nativeObservationRefs || []), observationRef];
    account.checks.latestNativeAttempt = { observedAt: obs.observedAt, failed, reason: failed ? Core.text(obs.failure) : null };
    if (obs.identity) {
      account.checks.identity = { publicIdMatched: obs.identity.publicIdMatched, name: obs.identity.name ?? null,
        observedAt: obs.observedAt, sourceUrl: sourceUrl(obs), evidenceRef: profileEvidenceId };
      account.checks.creatorQualification = { status: obs.identity.publicIdMatched ? obs.identity.qualificationStatus : 'uncertain',
        qualificationStatusRaw: obs.identity.qualificationStatus,
        reason: obs.identity.reason ?? null, observedAt: obs.observedAt,
        scope: '本轮操作性入组：公开自填女性＋个人创作者；不代表实名身份、受众关联、作品机制或趋势已证实', evidenceRef: profileEvidenceId };
      account.checks.originalCreator = obs.identity.publicIdMatched
        ? statusLabel[obs.identity.qualificationStatus] + '；' + (obs.identity.reason || '理由未记录')
        : '本次身份未匹配，资格记录不能归属此候选。';
      account.nativeFollowersRaw = obs.identity.followersRaw ?? null;
      // Provider display metrics stay untouched so their source/time does not silently change.
      if (obs.identity.publicIdMatched && sourceUrl(obs)) account.originalUrl = sourceUrl(obs);
    }
    account.checks.nativeReading = { scope, coverage: clone(obs.coverage || null), completeViewing: '未由此schema确认',
      evidenceRef: profileEvidenceId, observedAt: obs.observedAt };
    account.qualificationScope = '公开ID匹配与操作性入组分开；qualified仅表示公开自填女性＋个人创作者，不是实名身份或受众已核。主页卡片不等于完整作品。';
    account.verificationStatus = failed ? 'inaccessible' : obs.identity?.publicIdMatched === true && obs.identity.qualificationStatus === 'qualified'
      ? 'creator_qualified' : obs.identity?.publicIdMatched === true && obs.identity.qualificationStatus === 'excluded'
        ? 'creator_excluded' : 'original_checked';
    membership.attemptStatus = failed ? '访问失败（保留槽位）' : obs.identity?.publicIdMatched !== true
      ? '身份未匹配；资格不明；仅局部读取' : statusLabel[obs.identity.qualificationStatus] + '；仅局部读取';
    membership.lastObservationId = obs.id;
    membership.lastObservedAt = obs.observedAt;
    membership.nativeOutcome = failed ? 'inaccessible' : obs.identity?.publicIdMatched !== true ? 'unresolved'
      : obs.identity.qualificationStatus === 'qualified' ? 'qualified' : obs.identity.qualificationStatus === 'excluded' ? 'excluded' : 'unresolved';
    membership.readingInsufficient = !failed;
    data.log.push({ date: obs.observedAt, action: '原平台局部读取：' + obs.slotId,
      result: membership.attemptStatus + '；' + scope, platform: obs.platform, evidenceRef: profileEvidenceId });
  }
  for (const panel of data.meta.panelSummary) {
    const members = data.accounts.flatMap(a => (a.panelMembership || []).filter(m => m.panelId === panel.panelId));
    const attempted = members.filter(m => m.lastObservationId);
    panel.attempted = attempted.length;
    panel.qualified = attempted.filter(m => m.nativeOutcome === 'qualified').length;
    panel.unresolved = attempted.filter(m => m.nativeOutcome === 'unresolved').length;
    panel.inaccessible = attempted.filter(m => m.nativeOutcome === 'inaccessible').length;
    panel.excluded = attempted.filter(m => m.nativeOutcome === 'excluded').length;
    panel.readingInsufficient = attempted.filter(m => m.readingInsufficient).length;
    panel.unattempted = panel.frozenSlots - panel.attempted;
    panel.qualificationScope = 'qualified仅为公开自填女性＋个人创作者的操作性入组，不是实名或受众已核。仅统计当前原生文件中的槽位；每槽取最近观察。通过/未知/失败/排除互斥，读取不足另计且可重叠。未记录不证明尚未实际尝试；冻结分母不变。';
  }
  if (checked.length) {
    data.meta.dataSupplierOnly = false;
    data.meta.status = '供应商候选池 + 原平台局部读取；尚无趋势结论';
    data.meta.summary = '从灰豚候选池按冻结槽位核对原平台身份、主页卡片，并对部分帖子和默认评论窗口做局部抽样。尚缺可比时间序列与完整受众证据，不推断市场情绪排名或初主升。';
    data.meta.limitations = [...(data.meta.limitations || []), '主页首批可见非置顶卡片不保证按发表时间严格排序；日期可能另从搜索卡片读取，保留日期原文与具体来源，不自动换算日历日期。'];
  }
  data.methods.push({ id: 'native-reading-scope', title: '主页卡片只证明所读范围',
    body: '每次原生读取保留原始JSON、完整来源链接和读取时间；每张卡片保留标题、来源行序、显示点赞与置顶状态。身份匹配不等于女性创作者资格，女性创作者不等于女性受众。日期和评论缺失仍是缺失，不把6张卡片等同6次完整观看。失败保留原槽位；重试按最近记录更新槽位，所有历史仍留。', sources: [] });
}
module.exports = { validateNative, applyNativeObservations };
