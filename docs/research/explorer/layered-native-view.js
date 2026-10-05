(function () {
  'use strict';
  const C = window.ResearchLayeredNativeCore;
  const n = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  const text = value => value == null ? '未记录' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
  const statuses = { frame_missing: '供应商入口缺失', unattempted: '原站未尝试', working: '原站读取中', failed: '原站访问受阻', recorded: '本次记录已结案' };
  const qualification = { qualified: '原记录为操作资格通过；不等于运营者实名核验', supported_in_current_window: '原记录支持当前窗口操作资格；运营主体仍需审阅', provisional_scale: '粉丝规模暂定；整体操作资格待核', partial_or_unknown: '资格仅部分可见，仍有未知', uncertain: '提供者资格待核', excluded: '本轮资格不符', not_assessed: '提供者资格未评估' };
  const poolLabels = { ineligible_non_individual: '机构/非个人：不计入目标个人提供者分母', ineligible_by_recorded_rule: '原记录资格不符：不计入合格个人分母', recorded_rule_support_operator_review_pending: '原采集规则有支持；独立主体分类另列', provisional_scale_operator_review_pending: '原采集规模暂定；独立主体分类另列', individual_operator_or_qualification_unknown: '原记录中个人运营主体或资格未知', identity_unbound: '账号身份尚未绑定' };
  const subjectLabels = { personal_presentation_supported: '个人化呈现获有限支持', operator_unknown: '运营主体或个人资格未知', institutional_ineligible: '机构账号；个人范围不符', not_audited: '尚未接入独立主体审阅' };
  const natureLabels = { individual_content_provider_supported: '原材料支持个人内容呈现；不等于实际运营者已核', family_or_child_centered_provider: '家庭或儿童为内容中心；主体与成人女性资格另核', institutional_news_account_not_individual: '机构新闻账号；不符合女性个人提供者范围', animal_centered_provider: '动物为内容主体；个人运营者未知', curated_animal_content_provider: '动物内容汇编；个人运营者未知', unknown: '账号主体性质未知', not_assessed: '账号主体性质未评估', multi_person_provider: '多人主体，归属仍需核对', organization_or_business: '机构或商业主体' };
  let data = null, initial = null, problem = '', warnings = [], section = 'panel', layer = '', category = '', status = '', subjectGroup = '', selected = '', origin = '本轮派生快照';
  function button(label, action, cls = 'micro-button') { const b = n('button', cls, label); b.type = 'button'; b.addEventListener('click', action); return b; }
  function link(label, url) { const safe = C.safeUrl(url); if (!safe) return n('span', 'micro-muted', label + '（链接未记录）'); const a = n('a', '', label); a.href = safe; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
  function methodLinks() {
    const line = n('p', 'micro-method-links');
    for (const [label, file] of [['本轮方法与复用规则', 'METHOD_REPORT.md'], ['两项有限事件核验', 'FINITE_EVENT_CHECK.md']]) {
      const a = n('a', '', label + ' ↗'); a.href = '../data/xhs-layered-2026-10-06/' + file; a.target = '_blank'; a.rel = 'noopener noreferrer';
      if (line.childNodes.length) line.append(n('span', 'micro-muted', ' · ')); line.append(a);
    }
    return line;
  }
  function field(label, value) { const e = n('div', 'micro-field'); e.append(n('span', 'micro-label', label), n('div', '', text(value))); return e; }
  function disclosure(label, value) { const e = n('details', 'micro-disclosure'); e.append(n('summary', '', label), n('pre', '', text(value))); return e; }
  function time(raw) { const span = n('span', '', C.timeLabel(raw)); span.title = raw || '没有原始时间'; return span; }
  function setData(next, expectedHash) { const checked = C.validateBatch(next, { expectedManifestHash: expectedHash }); data = checked.data; warnings = checked.warnings; }
  try { if (window.RESEARCH_LAYERED_NATIVE_DATA) { setData(window.RESEARCH_LAYERED_NATIVE_DATA); initial = data; } } catch (e) { problem = e.message; }
  function metadata() { return { status: '两层研究 · ' + (data ? data.manifest.slots.length + '个冻结槽' : '待接入'), summary: 'KOC 1,000—10,000；KOL >10,000—100,000。规模、提供者资格和原站读取范围分别呈现。旧48批次仅作历史参考。', observedAt: data?.observedThrough, origin }; }
  function select(value, options, action, label) { const e = n('label', 'micro-select'); e.append(n('span', '', label)); const input = n('select'); options.forEach(([v, t]) => { const o = n('option', '', t); o.value = v; input.append(o); }); input.value = value; input.addEventListener('change', () => action(input.value)); e.append(input); return e; }
  function go(slotId, rerender) { selected = slotId; rerender(); requestAnimationFrame(() => { const d = document.querySelector('.micro-account-detail'); d?.scrollIntoView({ block: 'start' }); d?.focus({ preventScroll: true }); }); }
  function changeSection(next, rerender) { section = next; rerender(); requestAnimationFrame(() => { const top = document.querySelector('.micro-tabs'); top?.scrollIntoView({ block: 'start' }); top?.focus({ preventScroll: true }); }); }
  function pills(s) {
    const e = n('div', 'micro-stats'); [['计划框架槽', s.plannedSlots], ['冻结槽', s.frozenSlots], ['入口缺失', s.missingSlots], ['独立目标账号', s.uniqueTargets], ['原站已尝试账号', s.uniqueVisitedAccounts], ['仍在读取', s.workingAccounts], ['记录结案账号', s.finalizedAccounts], ['身份匹配账号', s.matchedAccounts]].forEach(([label, value]) => { const p = n('div'); p.append(n('strong', '', value), n('span', '', label)); e.append(p); }); return e;
  }
  function nativeScale(o) { const f = o?.followers; if (!f) return '原站规模未读'; const nominal = ['KOC', 'KOL'].includes(f.currentLayer) ? f.currentLayer : '未知/范围外'; return (f.raw || '原值未知') + ' · 采集名义层 ' + nominal + ' · ' + C.followerLayer(f).label; }
  function cardView(card, o) {
    const box = n('article', 'micro-card');
    box.append(n('p', 'micro-kicker', '屏内 ' + card.screenOrdinal + ' · ' + (card.pinned === true ? '置顶' : card.pinned === false ? '非置顶' : '置顶未知') + ' · ' + (card.partial === true ? '卡框部分入屏' : card.partial === false ? '卡框全部入屏' : '卡框范围未知')));
    const title = n('h4'); title.append(link(card.titleVisibleRaw || card.titleDomRaw || '标题未记录', card.url)); box.append(title);
    if (!card.titleVisibleRaw) box.append(n('p', 'micro-muted', '以上为DOM标题；不能据此声称标题全文在首屏可见。'));
    if (card.textPublicationStatus) box.append(n('p', 'micro-muted', '部分标题或视觉文字未随网页发布，保留原件本地追溯。'));
    box.append(field('封面实际观察', card.coverObservation || '尚无视觉描述，不能由标题补写'), field('封面范围', card.coverVisibility), field('封面读取状态', card.coverReadStatus));
    const p = C.list(o.postReadings).find(p => p.screenOrdinal === card.screenOrdinal);
    if (!p) { box.append(n('p', 'micro-muted', '这张卡对应的帖子尚未记录评论窗口。')); return box; }
    if (!C.usablePost(p, card)) { box.append(n('p', 'micro-alert', '帖子对应关系未确认；保留尝试，但不归入该目标帖的评论分母。')); return box; }
    box.append(link('打开本次原帖 ↗', p.sourceUrl || p.url || card.url));
    const w = p.commentWindow, scope = C.windowCoverage(w), d = n('details', 'micro-comments');
    d.append(n('summary', '', '评论窗口：' + (scope.recorded == null ? '尚未记录' : scope.recorded + '条记录') + ' · ' + scope.label));
    d.append(n('p', 'micro-muted', '公开版本只展示采样位置和范围；评论者ID、昵称、地区和未经审查的原文不随网页发布。记录数不等于独立用户数。'));
    C.list(w?.comments).forEach(c => {
      const line = n('div', 'micro-comment');
      line.append(n('strong', '', '位置 ' + (c.sourceOrdinal ?? c.ordinal)), n('span', '', c.hierarchy === 'top_level' ? '显式记录为顶层' : '层级未知或其他'), n('span', '', c.creatorBadge === true ? '有作者标记' : c.creatorBadge === false ? '未见作者标记' : '作者标记未知'), n('code', '', c.opaqueEvidenceKey)); d.append(line);
    });
    d.append(disclosure('窗口原始状态与范围', { orderRequested: w?.orderRequested, orderObservedRaw: w?.orderObservedRaw, orderEvidenceStatus: w?.orderEvidenceStatus, coverageStatus: w?.coverageStatus, repliesExpanded: w?.repliesExpanded })); box.append(d); return box;
  }
  function accountDetail(row) {
    const box = n('section', 'micro-account-detail micro-surface'); box.tabIndex = -1;
    const s = row.slot, o = row.observation;
    box.append(n('div', 'micro-kicker', s.slotId + ' · ' + s.layer + ' · ' + s.category), n('h3', '', o?.identity?.nameRaw || s.name));
    if (o?.identity?.nameDisplayPolicy || s.nameDisplayPolicy) box.append(disclosure('展示别名说明', o?.identity?.nameDisplayPolicy || s.nameDisplayPolicy));
    box.append(field('供应商公开号', s.publicId), field('本轮抽样入口层', s.layer + ' · 固定归属不因原站当前规模改变'), field('供应商粉丝原值', s.followers?.raw), field('供应商规模判读', C.followerLayer(s.followers).label), field('原站访问', statuses[row.status]));
    if (row.linked) box.append(n('p', 'micro-alert', '本槽引用同一公开号的 ' + o.primarySlotId + ' 访问；没有制造第二次访问。'));
    if (!o) { box.append(n('p', 'micro-muted', '原站尚未读取；不把供应商女性筛选当作原站资格。')); return box; }
    box.append(link('原站主页 ↗', o.identity?.sourceUrl || o.profileScreen?.sourceUrl), field('原站身份匹配', row.matched ? '公开号已精确对应' : '未确认；材料不计入目标内容/评论分母'), field('原站当前规模与精度', nativeScale(o)), field('提供者操作资格', qualification[o.qualification?.qualificationStatus] || '未识别的资格状态，保留未知'), field('账号主体性质', natureLabels[o.qualification?.providerNatureAssessment] || '主体性质尚未形成可映射判断'));
    box.append(field('目标个人提供者范围', poolLabels[C.individualPoolStatus(o)]));
    box.append(field('独立审阅 · 主体分类', subjectLabels[o.auditedSubjectAssessment?.group || 'not_audited']));
    if (o.auditedSubjectAssessment) box.append(n('p', 'micro-muted', '这是对个人化内容呈现的有限判断。实际运营者性别未知，受众性别未知；与供应商性别筛选、原采集状态分开。'), disclosure('主体审阅的来源绑定（原状态未改）', o.auditedSubjectAssessment));
    if (C.individualPoolStatus(o) === 'ineligible_non_individual') box.append(n('p', 'micro-alert', '机构误筛保留在冻结槽及访问记录中，用于说明入口筛选局限；不计作合格女性个人，相关事件只能单列机构来源。'));
    if (['KOC', 'KOL'].includes(o.followers?.currentLayer) && o.followers.currentLayer !== s.layer) box.append(n('p', 'micro-alert', '抽样入口是 ' + s.layer + '，原站当次显示名义层为 ' + o.followers.currentLayer + '。两者均保留；不把此差异当增长速度，也不自动迁移冻结分母。'));
    if (o.evidenceIntegrity?.originalEvidenceLost) box.append(n('p', 'micro-alert', o.evidenceIntegrity.originalProfileImageLost ? '原首屏图片归档丢失；保留当时描述与其他证据，不能独立复核原图。后来补拍不会替代原档。' : '部分原证据归档丢失；已记录损失说明，原观察与来源SHA保持不变。'));
    else if (o.evidenceIntegrity?.status === 'reference_verification_issue') box.append(n('p', 'micro-alert', '本地证据引用仍有完整性问题，不能据字段存在声称原档可复核。'));
    if (o.evidenceIntegrity) box.append(disclosure('原始证据完整性与修正来源', o.evidenceIntegrity));
    const summary = n('div', 'micro-summary'); summary.append(n('span', 'micro-label', '账号与目标用户特征 · 独立一句话'), n('p', '', o.accountAudienceSummary || (o.summaryStatus === 'recorded_pending_publication_review' ? '本地已记录，待发布审查；暂不展示未经审查推断。' : '本轮尚未撰写。'))); box.append(summary);
    if (o.summaryEvidence) box.append(disclosure('已审阅总结依据：事实、反馈与推断分列', o.summaryEvidence));
    if (C.list(o.curatedSummarySources).length) box.append(disclosure('总结修订/最小化草稿来源（文本须另经发布审阅）', o.curatedSummarySources));
    if (o.publicationReview) box.append(disclosure('本句发布审阅来源', { source: o.summarySource, reviews: o.publicationReview }));
    box.append(n('p', 'micro-muted', '资格只描述提供者公开自填与账号呈现；目标用户特征是局部推断，不等于受众人口核验。'));
    const timing = n('div', 'micro-field'); timing.append(n('span', 'micro-label', '实际读取时间'), time(o.actualReadingEndedAt || o.profileScreen?.observedAt || o.startedAt)); box.append(timing);
    box.append(disclosure('本次首屏与来源范围', { viewport: o.profileScreen?.viewport, scrollY: o.profileScreen?.scrollY, zoom: o.profileScreen?.zoom, visualArchiveStatus: o.profileScreen?.visualArchiveStatus, sourceFile: o.sourceFile, sourceHash: o.sourceHash, attemptId: o.attemptId, publicationScope: o.publicationScope }));
    if (!row.matched) return box;
    const cards = n('div', 'micro-card-grid'); C.list(o.profileScreen?.visibleCards).forEach(c => cards.append(cardView(c, o))); box.append(cards);
    if (!cards.childNodes.length) box.append(n('p', 'micro-muted', o.profileScreen?.status === 'explicit_empty' ? '当次主页有明确空态记录。' : '尚未取得可计的首屏卡片；不是零发帖结论。'));
    return box;
  }
  function panel(query, rerender) {
    const out = n('section');
    const tools = n('div', 'micro-filters'); tools.append(select(layer, [['', '两层全部'], ['KOC', 'KOC · 1千—1万'], ['KOL', 'KOL · >1万—10万']], v => { layer = v; rerender(); }, '规模来源层'), select(category, [['', '全部类目'], ...data.manifest.categoryOrder.map(c => [c, c])], v => { category = v; rerender(); }, '供应商类目'), select(status, [['', '全部状态'], ...Object.entries(statuses)], v => { status = v; rerender(); }, '访问 / 缺口')); out.append(tools);
    tools.append(select(subjectGroup, [['', '全部主体审阅分类'], ...Object.entries(subjectLabels)], v => { subjectGroup = v; rerender(); }, '独立主体审阅'));
    const rows = C.rows(data, { query, layer, category, status, subjectGroup });
    out.append(n('p', 'micro-muted', '显示 ' + rows.length + ' / ' + data.manifest.frameSlots.length + ' 个计划槽。筛选不改变分母；缺失槽继续可见。'));
    if (selected) { const r = C.rows(data).find(x => x.slot?.slotId === selected); if (r) out.append(accountDetail(r)); }
    const list = n('div', 'micro-account-list');
    rows.forEach(r => {
      const a = n('article', 'micro-account-row');
      a.append(n('span', 'micro-kicker', r.frame.slotId + ' · ' + r.category), n('span', 'micro-state', statuses[r.status]));
      if (!r.slot) { a.append(n('h3', '', '本层该类入口未取得'), n('p', 'micro-muted', r.frame.reason || '来源缺失，不补为零结果。')); }
      else { a.append(button(r.observation?.identity?.nameRaw || r.slot.name, () => go(r.slot.slotId, rerender), 'micro-account-name'), n('p', 'micro-muted micro-scale-line', '入口 ' + r.slot.layer + ' · ' + (r.slot.followers?.raw || '未知') + ' / 原站 ' + (r.observation?.followers?.raw || '未读') + (r.observation?.followers?.currentLayer ? ' · 名义 ' + r.observation.followers.currentLayer : '')));
        if (r.observation) a.append(n('p', 'micro-subject-line', '独立审阅：' + subjectLabels[r.observation.auditedSubjectAssessment?.group || 'not_audited']));
        if (r.observation?.accountAudienceSummary) a.append(n('p', 'micro-row-summary', r.observation.accountAudienceSummary));
        else a.append(n('p', 'micro-row-summary micro-muted', r.observation?.summaryStatus === 'recorded_pending_publication_review' ? '一句话待发布审查' : '一句话尚未记录'));
        a.append(disclosure(r.observation?.evidenceIntegrity?.originalEvidenceLost ? '原状态、精度与 QA · 原图归档丢失' : '原状态、精度与 QA', {
          供应商规模解析: C.followerLayer(r.slot.followers).label,
          原站规模解析: nativeScale(r.observation),
          原采集资格: qualification[r.observation?.qualification?.qualificationStatus] || '原站提供者资格未评估',
          原主体性质: natureLabels[r.observation?.qualification?.providerNatureAssessment] || '账号主体性质未知',
          个人范围: r.observation ? poolLabels[C.individualPoolStatus(r.observation)] : '未核',
          独立审阅范围: '只支持个人化呈现的有限判断；实际运营者性别及受众性别未知。',
          证据完整性: r.observation?.evidenceIntegrity || '未读',
          引用同身份槽: r.linked ? r.observation.primarySlotId : null,
          展示名政策: r.observation?.identity?.nameDisplayPolicy || r.slot.nameDisplayPolicy || null
        }));
      } list.append(a);
    }); out.append(list); return out;
  }
  function coverageView() {
    const out = n('section'), matrix = C.coverageMatrix(data);
    out.append(n('h2', '', '来源覆盖 · 两层分别核对'), n('p', 'micro-muted', '只有双方都有有效入口的 ' + matrix.filter(x => x.paired).length + ' 类具同期入口条件；这仍不保证样本统计可比。时间差是查询/观察差，不是跟进速度。'));
    const supportedPairs = matrix.filter(r => r.paired && ['KOC', 'KOL'].every(k => r.layers[k].auditedSubjectGroup === 'personal_presentation_supported'));
    out.append(n('p', 'micro-muted', '独立审阅中，双方个人化呈现均获有限支持的类目对：' + supportedPairs.length + '；其中双方原站名义规模也匹配原入口层：' + supportedPairs.filter(r => ['KOC', 'KOL'].every(k => r.layers[k].sameNativeNominalLayer === true)).length + '。这仍不是同事件配对，也不是已核女性运营者样本。'));
    const wrap = n('div', 'micro-table-wrap'), table = n('table', 'micro-table'), head = n('thead'), tr = n('tr'); ['供应商类目', 'KOC入口', 'KOL入口', '查询观察时间差'].forEach(t => tr.append(n('th', '', t))); head.append(tr); const body = n('tbody');
    matrix.forEach(r => { const row = n('tr'); row.append(n('th', '', r.category)); for (const k of ['KOC', 'KOL']) { const v = r.layers[k], td = n('td'); td.append(n('strong', '', v.available ? '来源可用' : '来源未取得'), v.available ? time(v.observedAt) : n('span', 'micro-muted', v.providerAttemptStatus === 'quota_failed' ? '已查询 · 额度失败' : '额度耗尽后未尝试')); if (v.available) td.append(n('p', 'micro-muted', '独立审阅：' + subjectLabels[v.auditedSubjectGroup])); row.append(td); } row.append(n('td', '', r.sourceTimeGapSeconds == null ? '无法比较' : Math.round(r.sourceTimeGapSeconds) + ' 秒')); body.append(row); }); table.append(head, body); wrap.append(table); out.append(wrap);
    out.append(disclosure('冻结协议与缺失原因', { frozenAt: data.manifest.frozenAt, nativeProtocol: data.manifest.nativeProtocol, missingFrameSlots: data.manifest.missingFrameSlots })); return out;
  }
  function eventView() {
    const out = n('section'); out.append(n('h2', '', '同事件对照'), n('p', 'micro-muted', '比较具体事件身份、实际采用帖与日期证据。精确同词不自动等于同一事件；首屏没看到不代表没跟进。'));
    const seeds = C.list(data.eventSeeds?.seeds);
    const namedSeeds = seeds.filter(s => typeof s.name === 'string' && s.namePublicationReview).length;
    if (!C.list(data.events).length) out.append(n('div', 'micro-empty', seeds.length ? '已接入 ' + seeds.length + ' 个本地事件种子，' + (namedSeeds ? namedSeeds + ' 个最小显示名已审；名称不等于同一事件成立。' : '仅公布来源元信息，对象名称仍待发布审阅。') + '对象关系与解释仍待核，当前不能判断哪一层跟进更快。' : '尚未接入经核对的同事件材料。当前不能判断哪一层跟进更快；这不是“市场没有事件”的结论。'));
    if (C.list(data.aggregateThemes).length) { const themes = n('section', 'micro-surface'); themes.append(n('h3', '', '去个人化主题聚合'), n('p', 'micro-muted', '仅为已审材料的宽主题，不关联某位评论者、逐评证据键或个人医疗/年龄身份。')); data.aggregateThemes.forEach(t => themes.append(n('p', '', t.text))); out.append(themes); }
    C.list(data.events).forEach(e => { const box = n('article', 'micro-surface'); box.append(n('h3', '', e.label || e.id), field('同一具体对象', e.objectIdentityStatus === 'same_object_verified' ? '审阅已核同一对象' : '对象身份仍待核'), field('同对象账号数', e.matchedAccountCount), field('至少2个独立账号', e.atLeastTwoReviewedIndependentAccounts ? '审阅记录支持；仍需留意共同运营/转载' : '尚未成立'), field('外部事件时间', e.eventTime?.status === 'anchored' ? [C.timeLabel(e.eventTime.earliestPossible), C.timeLabel(e.eventTime.latestPossible)] : '未核到事件时间锚'));
      C.list(e.eventTime?.sourceUrls).forEach(url => box.append(link('事件时间来源 ↗', url)));
      for (const a of C.list(e.accountAdoptions)) { const row = n('div', 'micro-field'); row.append(n('strong', '', a.slotId + ' · ' + a.publicId), link('打开绑定原帖 ↗', a.sourceUrl), n('p', 'micro-muted', nativeDateEvidence(a.dateEvidence))); box.append(row); }
      box.append(n('p', 'micro-muted', e.scope), disclosure('待核问题与下一步', { unknowns: e.unknowns, nextChecks: e.nextChecks }), disclosure('发布审阅来源', e.publicationReview)); out.append(box); });
    if (seeds.length) { const heading = n('div'); heading.append(n('h3', '', '事件种子待核队列'), n('p', 'micro-muted', '下列账号数只计已绑定的不同公开号，不等于运营主体相互独立；事件发生时间和帖文日期分别核查。')); out.append(heading); }
    seeds.forEach(seed => {
      const box = n('article', 'micro-surface'); box.append(n('h4', '', seed.id + ' · ' + (seed.name || '对象名称待发布审阅')), field('已绑定来源账号（不限个人）', seed.sourceAccountCount), field('其中机构来源', seed.institutionalSourceAccountCount || 0), field('合格个人账号数', '尚未完成运营主体资格审阅；不把来源总数当合格人数'), field('同一具体对象', '未发布核验结论'), field('至少2个独立账号', '尚未建立'), field('外部事件发生时间', '未核；不由帖文日期替代'));
      if (seed.namePublicationReview) box.append(n('p', 'micro-muted', '显示名已作最小化审阅；只用于辨认候选对象，不是趋势或可比事件结论。'), disclosure('显示名发布审阅', seed.namePublicationReview));
      const sources = n('details', 'micro-disclosure'); sources.append(n('summary', '', '来源账号、原帖与日期缺口'));
      for (const source of C.list(seed.sources)) {
        const o = data.observations.find(x => x.attemptId === source.attemptId), slot = data.manifest.slots.find(s => s.slotId === source.slotId), group = n('div', 'micro-field');
        group.append(n('strong', '', source.slotId + ' · ' + (o?.identity?.nameRaw || slot?.name || source.publicId)), n('p', 'micro-muted', '来源入口层：' + (slot?.layer || '未知') + '；原站读取：' + C.timeLabel(source.observedAt)), n('p', 'micro-muted', poolLabels[source.individualPoolStatus] || '个人运营者资格未知'));
        for (const post of C.list(source.posts)) { const p = n('p'); p.append(link('屏内 ' + post.screenOrdinal + ' 原帖 ↗', post.sourceUrl), n('span', 'micro-muted', ' · ' + nativeDateEvidence(post.dateEvidence))); group.append(p); }
        sources.append(group);
      }
      const displayScope = seed.name && seed.namePublicationReview?.outputValueSha256 ? String(seed.scope || '').replace('名称/解释未发布', '名称仅按单独审批显示，解释未发布') : seed.scope;
      box.append(sources, disclosure('种子来源与范围', { source: data.eventSeeds.source, seedId: seed.id, scopeForDisplay: displayScope })); out.append(box);
    }); return out;
  }
  function nativeDateEvidence(d) { if (d?.originalPublicationComparable) return '原发表时间区间：' + C.timeLabel(d.earliestPossible) + ' 至 ' + C.timeLabel(d.latestPossible) + '；仍不等于首次采用'; if (d?.timeKind === 'edited') return '仅编辑日期标签已录；原发表时间未知'; return d?.nativeLabelRecorded ? '帖文日期标签已录；绝对原发表时间未核' : '帖文日期未记录；原发表时间未知'; }
  function historyView(query) {
    const h = data.historicalReference, out = n('section'); out.append(n('h2', '', '旧48账号 · 历史参考'), n('p', 'micro-muted', h.scope), n('p', 'micro-muted', '历史粉丝显示数不等于本轮粉丝，历史操作资格不等于当前资格；不会用旧账号补齐14个缺失KOL入口。'));
    const list = n('div', 'micro-account-list');
    C.list(h.accounts).filter(a => !query || JSON.stringify([a.name, a.publicId]).toLowerCase().includes(query.toLowerCase())).forEach(a => { const card = n('article', 'micro-account-row'); card.append(n('span', 'micro-kicker', a.slotId), link(a.name, a.profileUrl), field('历史粉丝原值 / 候选层', [a.followers?.raw, C.followerLayer(a.followers).label]), field('历史操作资格', qualification[a.qualification?.status] || '未知'), field('本条历史读取时间', C.timeLabel(a.observedAt))); list.append(card); }); out.append(list); return out;
  }
  function poolView(query) {
    const out = n('section'); out.append(n('h2', '', '供应商入口池'), n('p', 'micro-muted', '保留供应商多来源与重复记录。入口层级和性别筛选未经过原站复核；可用行不等于合格提供者。'));
    const pool = data.providerPool;
    if (!pool) { out.append(n('div', 'micro-empty', '候选池投影未载入。')); return out; }
    out.append(disclosure('入口原始统计与局限', { totals: pool.totals, limitations: pool.limitations }));
    const candidates = C.list(pool.candidates).filter(a => !query || JSON.stringify([a.publicId, a.names, a.categoryProvenance]).toLowerCase().includes(query.toLowerCase()));
    out.append(n('p', 'micro-muted', '当前展示 ' + candidates.length + ' 条账号投影；来源是否可用在各条分别保留。'));
    const list = n('div', 'micro-account-list'); candidates.forEach(a => { const b = n('article', 'micro-account-row'); b.append(n('h3', '', a.latestDisplay?.name || a.names?.[0] || a.publicId), field('公开号', a.publicId), field('供应商粉丝原值', a.latestDisplay?.followers?.raw), field('可用类目来源', a.categoryProvenance), field('入口层', a.providerQueryLayers), disclosure('原始来源位置', C.list(a.provenance).map(p => ({ batchId: p.batchId, sourceFile: p.sourceFile, sourceSha256: p.sourceSha256, rowPosition: p.rowPosition, requestedCategory: p.requestedCategory, layer: p.layer, observedAt: p.observedAt, validForProviderCandidatePool: p.validForProviderCandidatePool })))); if (a.nameDisplayPolicy) b.append(disclosure('展示别名说明（不是原始昵称）', a.nameDisplayPolicy)); list.append(b); }); out.append(list); return out;
  }
  function render({ query = '', rerender = () => {} } = {}) {
    const out = n('section', 'micro-view');
    if (!data) { out.append(n('div', 'micro-empty', problem ? '数据尚未通过校验：' + problem : '等待真实本轮快照；没有预填账号或市场结论。')); return out; }
    const top = n('div', 'micro-intro'); top.append(n('p', '', 'KOC 1千—1万 / KOL >1万—10万 · 新批次独立核验，旧48仅作历史参考'), methodLinks(), disclosure('研究与发布边界', data.limitations)); out.append(top, pills(C.stats(data)));
    const counts = C.stats(data); out.append(n('p', 'micro-muted', '最新身份匹配记录中：' + counts.cards + ' 张首屏卡、' + counts.recordedComments + ' 条评论位置记录（显式顶层证据 ' + counts.confirmedTopLevelRecords + ' 条）；一句话本地已录 ' + counts.summariesRecorded + '、发布已审 ' + counts.summariesPublished + '。进行中材料不等于读取结案；结案也不等于全体评论已读。'));
    const subjects = counts.auditedSubjectGroups; out.append(n('p', 'micro-muted', '独立主体审阅：个人化呈现获有限支持 ' + (subjects.personal_presentation_supported || 0) + '，主体/个人资格未知 ' + (subjects.operator_unknown || 0) + '，机构不符 ' + (subjects.institutional_ineligible || 0) + '，未审 ' + (subjects.not_audited || 0) + '。全部实际运营者性别与受众性别仍未知。'));
    out.append(disclosure('与原采集状态分开：保留原统计与审阅来源', { nativeRecordedQualification: counts.qualification, nativeRecordedIndividualScope: counts.individualPoolScope, independentSubjectAudit: data.subjectAudit, explanation: '原始supported/provisional是采集时操作状态；独立审阅只对个人化呈现给有限支持，既不回写原状态，也不证明真实女性运营者。' }));
    const nav = n('nav', 'micro-tabs'); nav.tabIndex = -1; nav.setAttribute('aria-label', '两层研究分区'); [['panel', '冻结槽与阅读'], ['coverage', '覆盖矩阵'], ['pool', '供应商入口池'], ['events', '同事件对照'], ['history', '旧48历史参考']].forEach(([key, label]) => { const b = button(label, () => changeSection(key, rerender), section === key ? 'micro-button active' : 'micro-button'); b.setAttribute('aria-pressed', section === key ? 'true' : 'false'); nav.append(b); }); out.append(nav);
    const actions = n('div', 'micro-actions'), input = n('input'); input.type = 'file'; input.accept = '.json,application/json'; input.hidden = true;
    input.addEventListener('change', async () => { const file = input.files[0]; if (!file) return; try { if (file.size > C.MAX_BYTES) throw new Error('超过16MB，请拆分批次。'); const checked = C.parseImport(await file.text(), initial.manifestHash); data = checked.data; warnings = checked.warnings; selected = ''; origin = '本机导入：' + file.name; rerender(); } catch (e) { actions.after(n('p', 'micro-alert', '导入失败：' + e.message + '；原记录未改。')); } input.value = ''; });
    actions.append(button('导入本轮 JSON', () => input.click()), button('导出本轮 JSON', () => { const raw = JSON.stringify(data, null, 2); if (new TextEncoder().encode(raw).length > C.MAX_BYTES) { actions.after(n('p', 'micro-alert', '导出超过导入上限，请拆分；没有创建不完整文件。')); return; } const u = URL.createObjectURL(new Blob([raw], { type: 'application/json' })), a = n('a'); a.href = u; a.download = 'xhs-layered-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); }), button('恢复本轮快照', () => { setData(initial); origin = '本轮派生快照'; selected = ''; rerender(); }), input); out.append(actions, n('p', 'micro-muted', origin + '；导入只存当前页面内存，刷新恢复。不会修改旧研究，也不会自动抓取或同步GitHub。'));
    if (warnings.length) out.append(disclosure('需要关注的数据范围 · ' + warnings.length + '项', warnings));
    out.append(({ panel: () => panel(query, rerender), coverage: coverageView, pool: () => poolView(query), events: eventView, history: () => historyView(query) })[section]());
    out.append(disclosure('构建与观察时间、来源清单', { observedThrough: data.observedThrough, providerObservedThrough: data.providerObservedThrough, builtAt: data.builtAt, manifestHash: data.manifestHash, sourceFiles: data.sourceFiles })); return out;
  }
  window.ResearchLayeredNativeView = { render, metadata };
})();
