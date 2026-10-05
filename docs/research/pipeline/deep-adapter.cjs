'use strict';
// Offline projection of recorded, limited native reads. No requests or trend inference.
const Core = require('./paths.cjs').Core;
const clone = v => JSON.parse(JSON.stringify(v));
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const assert = (ok, text) => { if (!ok) throw new Error('Deep observations: ' + text); };
function validateDeep(input, data) {
  assert(object(input) && input.schemaVersion === 1 && Array.isArray(input.observations), 'expected {schemaVersion:1, observations:[...]}');
  const ids = new Set();
  return input.observations.map(obs => {
    assert(object(obs), 'observation must be object');
    for (const key of ['id', 'slotId', 'platform', 'noteId', 'observedAt', 'sourceUrl']) assert(typeof obs[key] === 'string' && obs[key].trim(), key + ' missing');
    assert(typeof obs.title==='string',obs.id+': title must preserve original string, possibly empty');
    assert(!ids.has(obs.id), 'duplicate id ' + obs.id); ids.add(obs.id);
    assert(['T', 'C', 'D', 'X'].includes(obs.pairRole), obs.id + ': unknown pairRole');
    assert(Number.isFinite(Date.parse(obs.observedAt)), obs.id + ': invalid observedAt');
    assert(Core.safeUrl(obs.sourceUrl), obs.id + ': unsafe sourceUrl');
    assert(object(obs.scope), obs.id + ': explicit scope required');
    assert(Array.isArray(obs.comments) && Array.isArray(obs.media), obs.id + ': comments/media arrays required');
    assert(obs.excludedAuthorComments == null || Number.isInteger(obs.excludedAuthorComments) && obs.excludedAuthorComments >= 0, obs.id + ': invalid excluded author count');
    const ordinals = new Set(), aliases = new Set();
    for (const c of obs.comments) {
      assert(object(c) && Number.isInteger(c.sourceOrdinal) && c.sourceOrdinal > 0, obs.id + ': comment ordinal invalid');
      assert(!ordinals.has(c.sourceOrdinal), obs.id + ': duplicate comment ordinal'); ordinals.add(c.sourceOrdinal);
      assert(typeof c.text === 'string' && typeof c.localAuthorAlias === 'string' && c.localAuthorAlias.trim(), obs.id + ': comment text/local alias required');
      assert(c.hasImage == null || typeof c.hasImage === 'boolean', obs.id + ': hasImage invalid');
      aliases.add(c.localAuthorAlias);
    }
    assert(obs.uniqueVisibleCommentAuthors == null || obs.uniqueVisibleCommentAuthors === aliases.size, obs.id + ': within-post visible alias count differs');
    for (const m of obs.media) {
      assert(object(m), obs.id + ': invalid media');
      for (const k of ['durationSeconds', 'currentTimeAtRead']) assert(m[k] == null || Number.isFinite(m[k]) && m[k] >= 0, obs.id + ': media.' + k + ' invalid');
    }
    const candidates = data.accounts.filter(a => a.platform === obs.platform && a.panelMembership?.some(m => m.slotId === obs.slotId));
    if(obs.pairRole==='X'){
      assert(candidates.length===0,obs.id+': external crosscheck cannot use frozen slot');
      assert(object(obs.externalIdentity)&&typeof obs.externalIdentity.publicId==='string'&&obs.externalIdentity.publicId&&obs.externalIdentity.qualificationStatus==='outside_core',obs.id+': external identity must explicitly remain outside core');
      return {obs,account:null};
    }
    assert(candidates.length === 1, obs.id + ': platform/slot must map to exactly one frozen account');
    const account = candidates[0], membership = account.panelMembership.find(m => m.slotId === obs.slotId);
    assert(Date.parse(obs.observedAt) >= Date.parse(membership.frozenAt), obs.id + ': predates frozen panel');
    return { obs, account };
  });
}
function applyDeepObservations(data, input) {
  const checked = validateDeep(input, data);
  data.deepSource = clone(input);
  for (const { obs, account } of checked) {
    const id = 'deep:' + obs.id, sourceId = 'deep-source:' + obs.id;
    assert(!data.evidence.some(e => e.id === id), 'evidence id collision ' + id);
    const scope = Core.text(obs.scope) + (obs.pairRole==='X'?'；面板外横查，不加入固定账号池或面板分母':obs.pairRole==='D'?'；诊断用途，不是 T/C 配对':'；T/C 为观察配对，非随机实验')+'；评论匿名别名只在本帖内有效，不表示全体受众或跨帖独立人数。';
    const title=obs.title.trim()?obs.title:((obs.description||'').split(/\r?\n/)[0].slice(0,160)||'原页无标题');
    const titleScope=obs.title.trim()?'original_title':'description_excerpt_original_title_empty';
    const correction=obs.id==='deep-xhs-e24-d'?'采集模板范围写有“视频抽样”，实际读取为图文首图；共两图，未逐图完整查看。保留原始范围文字，此处补充更正。':null;
    data.sources.push({ id: sourceId, title: obs.slotId + ' ' + obs.pairRole + ' 原帖局部深读', url: obs.sourceUrl, date: obs.observedAt, note: scope });
    data.evidence.push({ id, type: 'post_sample', kind: 'observation', platform: obs.platform, accountId: account?.uid??null,
      title,titleScope,correction,externalIdentity:obs.externalIdentity?clone(obs.externalIdentity):null,outsideCore:obs.pairRole==='X', noteId: obs.noteId, slotId: obs.slotId, pairRole: obs.pairRole,
      observedAt: obs.observedAt, publishedAt: null, publishedAtRaw: obs.publishedAtRaw ?? null,
      url: obs.sourceUrl, sourceRef: sourceId, status: 'reading_insufficient', scopeLimited: true,
      text: obs.description ?? '', observation: obs.contentObservation ?? '已记录标题、指标和局部读取范围。',
      interpretation: obs.interpretation ?? null, scope, rawDeepObservation: clone(obs) });
    for (const c of obs.comments) data.evidence.push({ id: id + ':comment-' + c.sourceOrdinal, type: 'comment_sample', kind: 'observation',
      platform: obs.platform, accountId: account?.uid??null, outsideCore:obs.pairRole==='X',externalIdentity:obs.externalIdentity?clone(obs.externalIdentity):null,title: obs.slotId + ' ' + obs.pairRole + '｜本帖评论 ' + c.sourceOrdinal + ' · ' + c.localAuthorAlias,
      parentEvidenceId: id, noteId: obs.noteId, sourceRowOrdinal: c.sourceOrdinal, localAuthorAlias: c.localAuthorAlias,
      localAliasScope: { platform: obs.platform, noteId: obs.noteId }, sourceRef: sourceId,
      url: obs.sourceUrl, observedAt: obs.observedAt, publishedAt: null, publishedAtRaw: c.dateRaw ?? null,
      verbatimQuote: c.text, observation: { textRaw: c.text, hasImage: c.hasImage ?? null, likesRaw: c.likesRaw ?? null, repliesRaw: c.repliesRaw ?? null },
      status: 'reading_insufficient', scopeLimited: true, scope: Core.text(obs.scope.comments) + '；具体层级与回复展开情况以原始采集范围为准；匿名别名仅本帖有效；原文为空不补写内容。',
      rawComment: clone(c) });
    if(account)account.deepObservationRefs = [...(account.deepObservationRefs || []), { id: obs.id, slotId: obs.slotId, pairRole: obs.pairRole, noteId: obs.noteId, evidenceRef: id, observedAt: obs.observedAt }];
    data.log.push({ date: obs.observedAt, action: obs.slotId + ' ' + obs.pairRole + ' 局部深读入档', result: '1 条原帖记录、' + obs.comments.length + ' 条本帖评论记录。默认窗口和局部抽样，非完整观看或目标受众核验。', platform: obs.platform });
  }
  data.methods.push({ id: 'deep-read-scope', title: 'T/C、诊断与面板外局部读取', body: 'T/C 仅为研究者选定的同账号观察配对标签，不是随机实验。D 为诊断用途，不等于创作者资格不明；X 为面板外横查，不加入账号池或冻结分母。日期、形式/时长、话题、商业标签与曝光差异不自动控制。保留原始日期、互动字符串、正文标签、评论原始行序与本帖匿名别名；缺失作者排除数不记为零。播放位置不等于观看时长，不生成情绪趋势。', sources: checked.map(({obs}) => 'deep-source:' + obs.id) });
  data.meta.limitations = [...(data.meta.limitations || []), '深读仍是局部视频/图片抽样与默认评论窗口。匿名别名仅在本帖有效，评论记录数不等于独立用户数；评论者受众身份未核验。商业/活动标签不自动证明付费合作。'];
  return data;
}
module.exports = { validateDeep, applyDeepObservations };
