/* Independent two-layer research module. No fetch, no old-batch mutation. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ResearchLayeredNativeCore = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const MAX_BYTES = 16 * 1024 * 1024;
  const list = x => Array.isArray(x) ? x : [];
  const clone = x => JSON.parse(JSON.stringify(x));
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  function inspect(x, depth = 0) {
    assert(depth < 30, '数据嵌套过深。');
    if (typeof x === 'string') assert(x.length <= 500000, '单段文字过长。');
    if (typeof x === 'number') assert(Number.isFinite(x), '不能包含非有限数字。');
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) {
      assert(!['__proto__', 'constructor', 'prototype'].includes(k), '不支持危险字段：' + k); inspect(v, depth + 1);
    }
  }
  function safeUrl(raw) {
    try { const u = new URL(raw); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; }
    catch (_) { return null; }
  }
  function timeLabel(raw) {
    if (!raw) return '未记录';
    if (!Number.isFinite(Date.parse(raw))) return String(raw);
    return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'medium', hour12: false }).format(new Date(raw)) + '（北京时间）';
  }
  function followerLayer(f) {
    const n = f?.numericValue ?? f?.value;
    if (!Number.isFinite(n)) return { layer: null, status: 'unknown', label: '粉丝规模未知' };
    const exact = f.precision === 'exact' || f.precision === 'display_integer' && f.boundsConventionKnown === true && f.lowerBound === n && f.upperBound === n;
    if (!exact && [1000, 10000, 100000].includes(n)) return { layer: null, status: 'boundary_unknown', label: '显示数在边界；精确层级待核' };
    const layer = n >= 1000 && n <= 10000 ? 'KOC' : n > 10000 && n <= 100000 ? 'KOL' : 'outside';
    return { layer, status: exact ? 'exact' : 'display_only', label: layer === 'outside' ? '按所录数值在两层范围外' : (exact ? layer + '（精确数值）' : layer + '候选（按显示数，非精确认证）') };
  }
  function validateManifest(m) {
    assert(m?.schemaVersion === 1 && Array.isArray(m.slots) && Array.isArray(m.frameSlots), '缺少有效的新冻结面板。');
    const slots = new Map(), frameIds = new Set();
    m.frameSlots.forEach(s => { assert(typeof s.slotId === 'string' && !frameIds.has(s.slotId), '框架槽位重复或缺失。'); frameIds.add(s.slotId); });
    m.slots.forEach(s => {
      assert(frameIds.has(s.slotId) && !slots.has(s.slotId), '冻结槽位不在框架或重复。');
      assert(['KOC', 'KOL'].includes(s.layer) && typeof s.publicId === 'string' && s.publicId, '冻结槽位层级/公开ID无效。');
      slots.set(s.slotId, s);
    });
    for (const s of m.slots) {
      const seen = new Set([s.slotId]); let current = s;
      while (current.duplicateOfSlot) {
        assert(!seen.has(current.duplicateOfSlot), '重复引用不能成环。'); seen.add(current.duplicateOfSlot);
        current = slots.get(current.duplicateOfSlot);
        assert(current && current.publicId === s.publicId, '重复槽必须指向相同公开ID的冻结槽。');
      }
    }
    return m;
  }
  function validateBatch(d, options = {}) {
    assert(d?.schemaVersion === 1 && d.kind === 'xhs_layered_native_batch' && !d.exampleOnly, '不是实际两层研究快照。'); inspect(d);
    validateManifest(d.manifest);
    assert(/^[a-f0-9]{64}$/i.test(d.manifestHash || ''), '清单SHA缺失。');
    if (options.expectedManifestHash) assert(d.manifestHash === options.expectedManifestHash, '导入不能静默替换当前冻结清单。');
    assert(Array.isArray(d.observations), 'observations必须是数组。');
    for (const s of list(d.sourceFiles)) assert(!Object.hasOwn(s, 'raw'), '发布快照不能嵌入原始来源正文。');
    const forbidden = new Set(['profileTextRaw', 'descriptionRaw', 'providerNatureRaw', 'rawRow', 'nativeCommentId', 'nativeIdSource', 'creatorBadgeEvidence', 'coverImageSrc', 'avatarUrl', 'commenterName', 'commenterId', 'ipLocation']);
    (function checkPublication(value) { if (!value || typeof value !== 'object') return; for (const [k, v] of Object.entries(value)) { assert(!forbidden.has(k), '发布快照包含未允许原文字段：' + k); checkPublication(v); } })(d);
    const ids = new Set(), warnings = [];
    for (const o of d.observations) {
      assert(o.attemptId && !ids.has(o.attemptId), '访问记录attemptId缺失或重复。'); ids.add(o.attemptId);
      const slot = d.manifest.slots.find(s => s.slotId === o.primarySlotId);
      assert(slot && o.targetPublicId === slot.publicId, '访问目标与冻结槽不匹配：' + o.attemptId);
      assert(o.manifestHash === d.manifestHash, '访问绑定的清单SHA不符。');
      if (o.auditedSubjectAssessment) {
        const a = o.auditedSubjectAssessment;
        assert(['personal_presentation_supported', 'operator_unknown', 'institutional_ineligible'].includes(a.group) && a.actualOperatorGender === 'unknown' && a.audienceGender === 'unknown', '主体审阅分类或未知边界无效');
        assert(a.sourceFinal?.file === o.sourceFile && a.sourceFinal.sha256 === o.sourceHash && a.sourceSummary?.file === o.summarySource?.file && a.sourceSummary.sha256 === o.summarySource?.sha256, '主体审阅未绑定本次来源');
      }
      if (o.startedAt && d.manifest.frozenAt) assert(Date.parse(o.startedAt) >= Date.parse(d.manifest.frozenAt), '读取早于本轮冻结。');
      const cards = list(o.profileScreen?.visibleCards), ords = new Set();
      cards.forEach(c => { assert(Number.isInteger(c.screenOrdinal) && c.screenOrdinal > 0 && !ords.has(c.screenOrdinal), '首屏卡片序号缺失/重复。'); ords.add(c.screenOrdinal); });
      const postOrds = new Set();
      for (const p of list(o.postReadings)) {
        const ordinal = p.screenOrdinal;
        assert(ords.has(ordinal) && !postOrds.has(ordinal), '帖文未唯一关联首屏卡片。'); postOrds.add(ordinal);
        const card = cards.find(c => c.screenOrdinal === ordinal);
        if (!usablePost(p, card)) warnings.push(o.attemptId + ' / 屏内' + ordinal + ' 详情未绑定该首屏帖文；保留访问记录，不计入目标帖文与评论分母。');
        const w = p.commentWindow, comments = list(w?.comments), positions = new Set();
        assert(comments.length <= 10, '当前协议至多记录10个默认评论位置。');
        comments.forEach(c => { const n = c.sourceOrdinal ?? c.ordinal; assert(Number.isInteger(n) && n >= 1 && n <= 10 && !positions.has(n), '评论位置缺失/重复。'); positions.add(n); assert(!Object.hasOwn(c, 'text') && !Object.hasOwn(c, 'publishedAtRaw') && !Object.hasOwn(c, 'localCommentKey'), '发布评论位置不得含原话、个人时间或原生映射键。'); });
        if (!sequentialPositions(comments)) warnings.push(o.attemptId + ' / 屏内' + ordinal + ' 评论位置未按1起连续记录；保留已录位置，不称默认前N条完整窗口。');
        if (w?.observedTopLevelCount != null && w.observedTopLevelCount !== comments.filter(c => c.hierarchy === 'top_level').length) warnings.push(o.attemptId + ' / 屏内' + ordinal + ' 顶层声明数与显式层级记录不一致。');
        if (w && windowCoverage(w).status === 'scope_unknown') warnings.push(o.attemptId + ' / 屏内' + ordinal + ' 评论范围或层级尚未核清。');
      }
    }
    for (const e of list(d.events)) {
      for (const a of list(e.accountAdoptions)) if (a.attemptId && !ids.has(a.attemptId)) warnings.push('事件 ' + e.id + ' 引用本批未见访问：' + a.attemptId);
    }
    return { data: d, warnings };
  }
  function isMatched(o) {
    if (o?.identity?.matchStatus !== 'matched') return false;
    const observed = String(o.identity.publicIdObservedRaw ?? '').replace(/^小红书号[：:]\s*/, '').trim();
    return observed === o.targetPublicId && (!o.identity.expectedPublicId || o.identity.expectedPublicId === o.targetPublicId);
  }
  function usablePost(p, card) {
    if (['wrong_page', 'failed', 'not_attempted'].includes(p.access?.status || p.status)) return false;
    const actual = p.actualNoteId || p.noteId, expected = p.expectedNoteId || card?.noteId;
    if (!card?.noteId || !actual || !expected || actual !== expected || actual !== card.noteId) return false;
    const urlIds = [p.sourceUrl, p.url, card.url].map(noteIdFromUrl).filter(Boolean);
    return urlIds.every(id => id === card.noteId);
  }
  function noteIdFromUrl(raw) {
    try {
      const u = new URL(raw);
      if (u.hostname !== 'xiaohongshu.com' && !u.hostname.endsWith('.xiaohongshu.com')) return null;
      const match = u.pathname.match(/^\/(?:explore|discovery\/item)\/([a-f0-9]{24})(?:\/|$)/i)
        || u.pathname.match(/^\/user\/profile\/[^/]+\/([a-f0-9]{24})(?:\/|$)/i);
      return match ? match[1] : null;
    } catch (_) { return null; }
  }
  function sequentialPositions(comments) {
    return Array.isArray(comments) && comments.every((c, i) => (c.sourceOrdinal ?? c.ordinal) === i + 1);
  }
  function windowCoverage(w) {
    if (!w || !Array.isArray(w.comments)) return { status: 'unrecorded', recorded: null, confirmedTopLevel: null, label: '评论窗口尚未记录' };
    const n = w.comments.length, top = w.comments.filter(c => c.hierarchy === 'top_level' && c.hierarchyEvidence).length;
    const base = { recorded: n, confirmedTopLevel: top };
    const orderKnown = ['observed', 'confirmed', 'native_default_without_explicit_sort_label'].includes(w.orderEvidenceStatus);
    if (n === 0 && w.coverageStatus === 'explicit_no_comments' && (w.endEvidenceRaw || list(w.endEvidenceRefs).length)) return { ...base, status: 'explicit_empty', label: '当次页面明确无评论' };
    if (!sequentialPositions(w.comments)) return { ...base, status: 'scope_unknown', label: '已保存部分评论位置；未按1起连续记录，默认前N条范围未知' };
    if (top !== n || !orderKnown || w.repliesExpanded === true) return { ...base, status: 'scope_unknown', label: '已保存记录；层级或默认顺序证据仍有限' };
    if (n === 10) return { ...base, status: 'ten_positions', label: '10个默认顶层位置；不代表全部评论' };
    if (w.coverageStatus === 'confirmed_end_below_ten' && (w.endEvidenceRaw || list(w.endEvidenceRefs).length)) return { ...base, status: 'confirmed_end', label: '不足10条；有当次终点证据' };
    return { ...base, status: 'short_unknown', label: '初始窗口不足10条；终点未知' };
  }
  function latestFor(d, publicId) {
    return d.observations.filter(o => o.targetPublicId === publicId).sort((a, b) => (Date.parse(b.actualReadingEndedAt || b.completedAt || b.startedAt) || 0) - (Date.parse(a.actualReadingEndedAt || a.completedAt || a.startedAt) || 0))[0] || null;
  }
  function rows(d, filters = {}) {
    const q = String(filters.query || '').trim().toLowerCase();
    return d.manifest.frameSlots.map(frame => {
      const slot = d.manifest.slots.find(s => s.slotId === frame.slotId) || null;
      const observation = slot ? latestFor(d, slot.publicId) : null;
      const matched = isMatched(observation);
      const status = !slot ? 'frame_missing' : !observation ? 'unattempted' : observation.access?.status === 'failed' ? 'failed' : observation.recordState === 'working' || !observation.completedAt ? 'working' : 'recorded';
      return { frame, slot, observation, matched, status, linked: !!observation && observation.primarySlotId !== slot.slotId, layer: frame.layer, category: frame.category };
    }).filter(r => (!filters.layer || r.layer === filters.layer) && (!filters.category || r.category === filters.category) && (!filters.status || r.status === filters.status) && (!filters.subjectGroup || (r.observation?.auditedSubjectAssessment?.group || 'not_audited') === filters.subjectGroup) && (!q || JSON.stringify([r.slot, r.observation?.identity?.nameRaw, r.observation?.accountAudienceSummary]).toLowerCase().includes(q)));
  }
  function coverageMatrix(d) {
    return d.manifest.categoryOrder.map(category => {
      const layers = {};
      for (const layer of ['KOC', 'KOL']) {
        const slot = d.manifest.slots.find(s => s.layer === layer && s.category === category);
        const missing = d.manifest.frameSlots.find(s => s.layer === layer && s.category === category && s.frameStatus === 'frame_missing');
        const source = slot && list(d.manifest.sourceManifest).find(s => s.sourceFile === slot.sourceFile && s.sourceSha256 === slot.sourceSha256);
        const o = slot && latestFor(d, slot.publicId);
        layers[layer] = { available: !!slot, slotId: slot?.slotId || missing?.slotId, observedAt: source?.observedAt || null, sourceFile: slot?.sourceFile || missing?.dataCapture?.sourceFile || null, reason: missing?.reason || null, providerAttemptStatus: missing?.providerAttemptStatus || null,
          auditedSubjectGroup: o?.auditedSubjectAssessment?.group || 'not_audited', sameNativeNominalLayer: o && isMatched(o) && ['KOC', 'KOL'].includes(o.followers?.currentLayer) ? o.followers.currentLayer === layer : null };
      }
      const times = ['KOC', 'KOL'].map(k => Date.parse(layers[k].observedAt));
      return { category, layers, paired: layers.KOC.available && layers.KOL.available, sourceTimeGapSeconds: times.every(Number.isFinite) ? Math.abs(times[0] - times[1]) / 1000 : null };
    });
  }
  function stats(d, { layer = null } = {}) {
    const filtered = rows(d, { layer }), selected = filtered.filter(r => r.slot), ids = new Set(selected.map(r => r.slot.publicId));
    const visits = d.observations.filter(o => ids.has(o.targetPublicId));
    const latest = [...ids].map(id => latestFor(d, id)).filter(Boolean);
    const s = { plannedSlots: filtered.length, frozenSlots: selected.length, missingSlots: filtered.length - selected.length, uniqueTargets: ids.size, visitRecords: visits.length,
      actuallyAttemptedSlots: new Set(visits.map(o => o.primarySlotId)).size, slotsWithObservationReference: filtered.filter(r => r.observation).length, uniqueVisitedAccounts: new Set(visits.map(o => o.targetPublicId)).size,
      workingAccounts: latest.filter(o => o.recordState === 'working' || !o.completedAt).length, finalizedAccounts: latest.filter(o => o.recordState !== 'working' && !!o.completedAt).length,
      matchedAccounts: latest.filter(isMatched).length, qualification: {}, individualPoolScope: {}, auditedSubjectGroups: {}, nativeNominalLayers: {}, identityUnboundQualificationRecords: 0, cards: 0, postWindows: 0, recordedComments: 0, confirmedTopLevelRecords: 0, windowStatus: {}, summaries: 0, summariesRecorded: 0, summariesPublished: 0 };
    for (const o of latest) {
      if (!isMatched(o)) { s.identityUnboundQualificationRecords++; continue; }
      const q = o.qualification?.qualificationStatus || 'not_assessed'; s.qualification[q] = (s.qualification[q] || 0) + 1;
      const scope = individualPoolStatus(o); s.individualPoolScope[scope] = (s.individualPoolScope[scope] || 0) + 1;
      const subject = o.auditedSubjectAssessment?.group || 'not_audited'; s.auditedSubjectGroups[subject] = (s.auditedSubjectGroups[subject] || 0) + 1;
      const nominal = recordedNominalLayer(o); s.nativeNominalLayers[nominal] = (s.nativeNominalLayers[nominal] || 0) + 1;
      const cards = list(o.profileScreen?.visibleCards); s.cards += cards.length;
      if (o.summaryStatus && o.summaryStatus !== 'not_recorded') s.summariesRecorded++;
      if (typeof o.accountAudienceSummary === 'string' && o.accountAudienceSummary.trim()) { s.summaries++; s.summariesPublished++; }
      for (const p of list(o.postReadings)) {
        if (!usablePost(p, cards.find(c => c.screenOrdinal === p.screenOrdinal))) continue;
        s.postWindows++; const w = windowCoverage(p.commentWindow); s.recordedComments += w.recorded || 0; s.confirmedTopLevelRecords += w.confirmedTopLevel || 0; s.windowStatus[w.status] = (s.windowStatus[w.status] || 0) + 1;
      }
    }
    return s;
  }
  function individualPoolStatus(o) {
    if (!isMatched(o)) return 'identity_unbound';
    const q = o.qualification;
    if (['institutional_news_account_not_individual', 'organization_or_business'].includes(q?.providerNatureAssessment)) return 'ineligible_non_individual';
    if (q?.qualificationStatus === 'excluded') return 'ineligible_by_recorded_rule';
    if (q?.providerNatureAssessment === 'individual_content_provider_supported' && q?.genderEvidenceRecorded === true) {
      if (q.qualificationStatus === 'supported_in_current_window') return 'recorded_rule_support_operator_review_pending';
      if (q.qualificationStatus === 'provisional_scale') return 'provisional_scale_operator_review_pending';
    }
    return 'individual_operator_or_qualification_unknown';
  }
  function recordedNominalLayer(o) { return ['KOC', 'KOL'].includes(o.followers?.currentLayer) ? o.followers.currentLayer : 'unknown_or_outside'; }
  function eventTiming(adoption) {
    const t = adoption?.publicationTime;
    if (t?.timeKind !== 'original' || !Number.isFinite(Date.parse(t.earliestPossible)) || !Number.isFinite(Date.parse(t.latestPossible)) || Date.parse(t.earliestPossible) > Date.parse(t.latestPossible)) return { comparable: false, label: '原发表时间未核；不计算采用快慢' };
    return { comparable: true, label: '该帖原发表区间可对照；仍不等于账号首次采用', earliestPossible: t.earliestPossible, latestPossible: t.latestPossible };
  }
  function parseImport(text, manifestHash) {
    assert(typeof text === 'string' && new TextEncoder().encode(text).length <= MAX_BYTES, '文件过大或不是文字。');
    return validateBatch(JSON.parse(text), { expectedManifestHash: manifestHash });
  }
  return { MAX_BYTES, list, clone, safeUrl, timeLabel, followerLayer, validateManifest, validateBatch, isMatched, usablePost, noteIdFromUrl, sequentialPositions, windowCoverage, latestFor, rows, coverageMatrix, stats, individualPoolStatus, eventTiming, parseImport };
});
