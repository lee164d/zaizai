/* Reproducible, offline import. No website requests, inference, or credential access. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {Core,site:DEFAULT_OUTPUT,research:DEFAULT_RESEARCH}=require('./paths.cjs');
const { applyNativeObservations } = require('./native-adapter.cjs');
const { applyDeepObservations } = require('./deep-adapter.cjs');
const { loadCoding, applyCoding } = require('./coding-adapter.cjs');
const { loadContentMap, applyContentMap } = require('./content-map-adapter.cjs');
const { writeStandalone } = require('./make-standalone.cjs');
const {applyResearchAttachments,applyCandidates}=require('./research-attachments.cjs');
const RAW_FILES = ['xhs-all-01', 'xhs-category-sweep-01', 'dy-all-01', 'dy-category-sweep-01'];
const PANEL_FILES = ['panel-xhs-frozen.json', 'panel-dy-frozen.json','panel-xhs-extension-frozen.json'];
const clone = v => JSON.parse(JSON.stringify(v));
const sha256 = v => crypto.createHash('sha256').update(v).digest('hex');
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const unique = values => [...new Set(values)];
function readJSON(file) {
  const bytes = fs.readFileSync(file);
  return { value: JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, '')), sha256: sha256(bytes) };
}

// Only convert the displayed number; never interpret it as precise underlying data.
function parseDisplayNumber(raw) {
  if (typeof raw === 'number') return { value: Number.isFinite(raw) ? raw : null, approximate: false };
  if (typeof raw !== 'string') return { value: null, approximate: false };
  const original = raw.trim();
  const clean = original.replace(/,/g, '').replace(/^[约≈~]\s*/, '');
  const match = /^([+-]?\d+(?:\.\d+)?)\s*([w万k千m亿]?)\s*(\+)?$/i.exec(clean);
  if (!match) return { value: null, approximate: false };
  const unit = match[2].toLowerCase();
  const multiplier = { '': 1, w: 10000, 万: 10000, k: 1000, 千: 1000, m: 1000000, 亿: 100000000 }[unit];
  if (multiplier == null) return { value: null, approximate: false };
  const parts = match[1].split('.'), decimals = (parts[1] || '').length;
  const value = Number(parts.join('')) * multiplier / 10 ** decimals;
  return { value: Number.isFinite(value) ? value : null, approximate: Boolean(unit || match[3] || /^[约≈~]/.test(original)) };
}
function field(row, names) {
  for (const name of names) if (Object.hasOwn(row, name)) return row[name];
  return null;
}
function sourceURL(raw) { return raw.sourceUrl || raw.url || ''; }
function captureUnits(raw) {
  const columns = raw.columns || raw.fields;
  assert(Array.isArray(columns) && columns.every(x => typeof x === 'string'), raw.batchId + ': columns missing');
  assert(new Set(columns).size === columns.length, raw.batchId + ': duplicate columns');
  const batches = raw.batches || [{ category: raw.filters?.category || '全部', observedAt: raw.observedAt, count: raw.reportedCount, rows: raw.rows }];
  return batches.map((batch, batchIndex) => {
    assert(Array.isArray(batch.rows), raw.batchId + ': rows missing');
    assert(typeof batch.observedAt === 'string' && Number.isFinite(Date.parse(batch.observedAt)), raw.batchId + ': observation time missing');
    return {
      raw, batch, columns, batchIndex: raw.batches ? batchIndex : null,
      key: raw.batchId + (raw.batches ? ':batch-' + batchIndex : ''),
      category: batch.category || raw.filters?.category || '全部',
      excluded: Boolean(batch.audit),
      rows: batch.rows.map((values, arrayIndex) => {
        assert(Array.isArray(values) && values.length === columns.length, raw.batchId + ': row length mismatch at ' + arrayIndex);
        const mapped = Object.fromEntries(columns.map((name, i) => [name, values[i]]));
        return { values, mapped, arrayIndex, ordinal: mapped.sourceRowOrdinal ?? arrayIndex + 1 };
      })
    };
  });
}

function makeAccountObservation(unit, row) {
  const r = row.mapped, raw = unit.raw;
  assert(typeof r.publicId === 'string' && r.publicId.trim(), unit.key + ': publicId missing; no fallback to providerRow allowed');
  assert(typeof r.name === 'string' && r.name.trim(), unit.key + ': name missing');
  const uid = raw.platform + ':' + r.publicId;
  const followerRaw = field(r, ['followersRaw', 'followers']);
  const followers = parseDisplayNumber(followerRaw);
  assert(followers.value == null || followers.value >= 0, uid + ': negative follower count');
  const notesRaw = field(r, ['notesLast7Days', 'notesLast7DaysRaw']);
  const notes = parseDisplayNumber(notesRaw);
  const tags = field(r, ['providerTags', 'providerTag']);
  const metricsRaw = Object.fromEntries(Object.entries(r).filter(([k]) => !['publicId', 'name', 'providerRow', 'sourceRowOrdinal', 'providerTag', 'providerTags'].includes(k)));
  const evidenceId = 'provider:' + unit.key + ':row-' + row.ordinal;
  return {
    uid, platform: raw.platform, publicId: r.publicId, name: r.name,
    provider: raw.provider, providerCategory: unit.category,
    providerTags: Array.isArray(tags) ? clone(tags) : tags ? [tags] : [],
    followers: followers.value, followersRaw: followerRaw,
    followersApproximate: followers.approximate,
    notes7: raw.platform === 'xiaohongshu' ? notes.value : null,
    metricsRaw, sourceUrl: sourceURL(raw), observedAt: unit.batch.observedAt,
    verificationStatus: 'provider_only', originalUrl: null,
    checks: {
      providerGender: raw.filters?.creatorGender || raw.filters?.gender || null,
      originalCreator: '未核原平台身份与创作者资格',
      audienceRelevance: '未知；数据商女性筛选不证明受众性别或目标人群关联'
    },
    notes: raw.platform === 'douyin'
      ? '仅灰豚表格记录；近30日为页面整体说明，平均点赞分母及更新口径未知。providerRow含可变序号，仅保留定位，不作稳定身份。'
      : '仅灰豚表格记录；指数公式、统计更新与平均互动分母尚未核清，不能据此判断初升。',
    provenance: [{
      batchId: raw.batchId, sourceBatchIndex: unit.batchIndex,
      sourceFile: 'raw/' + raw.batchId + '.json', captureId: unit.key,
      rowOrdinal: row.ordinal, sourceArrayIndex: row.arrayIndex,
      sourceCategory: unit.category, providerRow: r.providerRow,
      filters: clone({ ...raw.filters, category: unit.category }),
      filtersRaw: clone(raw.filters || {}), sort: raw.sort || null,
      observedAt: unit.batch.observedAt, sourceUrl: sourceURL(raw),
      reportedCountRaw: unit.batch.count ?? raw.reportedCount ?? null,
      periodLabel: raw.periodLabel || raw.visibleWindowLabel || null,
      evidenceRef: evidenceId, rawColumns: clone(unit.columns), rawValues: clone(row.values)
    }]
  };
}

function createBaseData(rawInputs) {
  const data = {
    meta: {
      title: 'X 市场观察工作台', version: '0.1', observedAt: '',
      status: '供应商候选池；原平台核验另记', progress: null,
      publicationTarget: 'private_repo',
      summary: '从灰豚已读取的公开账号统计建立待核池，保留来源、排序和固定面板。当前快照不能证明目标受众、情绪共性或初主升。',
      limitations: [
        '数据商筛选不是原平台资格核验；女性创作者标注不能证明评论者或受众为女性。',
        '小红书31类仅为各类目默认排序前10行，加全类目前30行；并非随机或代表性市场样本。',
        '抖音仅全类目20行和居家20行有效；其余28个计划类目因免费当日额度耗尽未读，未知不能填零。',
        '粉丝数保留w/万等原始约数；换算值只用于筛选，不是个位精度承诺，也不计算短时增长。',
        '小红书与抖音时间窗、指数与平均互动分母不同或未明；两平台分别统计，不能相加成同口径市场量。',
        '面板在原生轻读前冻结；访问失败、资格未知与读取不足保留槽位，不能替换成成功样本。'
      ], panelSummary: [],
      dataSupplierOnly: true,
      displayRule: '同平台publicId去重，展示最近有效观察；全历史来源行保留。publicId是供应商显示的原平台公开标识，尚未核定原生稳定性。'
    },
    accounts: [], events: [], evidence: [], coverage: [], methods: [], sources: [], log: [],
    sourceBatches: rawInputs.map(i => ({ file: i.file, sha256: i.sha256, raw: clone(i.raw) })),
    panels: []
  };
  const byUID = new Map();
  for (const input of rawInputs) {
    const raw = input.raw;
    assert(['xiaohongshu', 'douyin'].includes(raw.platform), 'unsupported platform');
    assert(RAW_FILES.includes(raw.batchId), 'unexpected source batch');
    const units = captureUnits(raw);
    const validRows = units.filter(u => !u.excluded).reduce((n, u) => n + u.rows.length, 0);
    const times = units.map(u => u.batch.observedAt).sort((a, b) => Date.parse(a) - Date.parse(b));
    data.sources.push({ id: raw.batchId, title: raw.provider + '｜' + raw.batchId, url: sourceURL(raw), date: times.at(-1),
      note: '实际可见表格采集批次；有效来源行 ' + validRows + '。不代表平台全部账号。',
      file: input.file, sha256: input.sha256, filters: clone(raw.filters), sort: raw.sort });
    for (const unit of units) {
      data.coverage.push({ platform: raw.platform, category: unit.category,
        status: unit.excluded ? 'audit_excluded' : 'provider_only',
        rows: unit.excluded ? null : unit.rows.length, observedRows: unit.rows.length,
        includedInPool: !unit.excluded, sourceUrl: sourceURL(raw), observedAt: unit.batch.observedAt,
        batchId: raw.batchId, sourceBatchIndex: unit.batchIndex, captureId: unit.key,
        reportedCountRaw: unit.batch.count ?? raw.reportedCount ?? null,
        note: unit.excluded ? unit.batch.audit + '；观察行数保留在observedRows，入池行数不适用。'
          : '仅可见窗口 ' + unit.rows.length + ' 行；来源筛选类目，可能与供应商标签不同；跨类目可重复。' });
      data.log.push({ date: unit.batch.observedAt, action: (unit.excluded ? '排除审计批次：' : '读取供应商批次：') + unit.key,
        result: unit.excluded ? unit.batch.audit : unit.category + '：' + unit.rows.length + ' 个有效来源行，未核原平台。', platform: raw.platform });
      if (unit.excluded) continue;
      for (const row of unit.rows) {
        const next = makeAccountObservation(unit, row), provenance = next.provenance[0];
        const previous = byUID.get(next.uid);
        if (previous) {
          const history = previous.provenance.concat(next.provenance);
          const latest = Date.parse(next.observedAt) >= Date.parse(previous.observedAt) ? next : previous;
          byUID.set(next.uid, { ...latest, provenance: history });
        } else byUID.set(next.uid, next);
        data.evidence.push({
          id: provenance.evidenceRef, platform: raw.platform, accountId: next.uid,
          type: 'provider_row', kind: 'provider_snapshot', status: 'provider_only',
          title: next.name + '｜' + unit.category + '｜来源第' + row.ordinal + '行',
          url: sourceURL(raw), sourceRef: raw.batchId, observedAt: unit.batch.observedAt, publishedAt: null,
          text: unit.columns.map((c, i) => c + '：' + String(row.values[i] ?? '未知')).join('；'),
          scope: '供应商当前渲染表格第' + row.ordinal + '行；本窗口' + unit.rows.length + '行；未读取该账号原生帖子或评论。',
          captureId: unit.key, sourceRowOrdinal: row.ordinal
        });
      }
    }
    if (raw.platform === 'douyin' && raw.limitation) {
      const validCategories = new Set(units.filter(u => !u.excluded).map(u => u.category));
      for (const category of raw.limitation.plannedCategories || []) if (!validCategories.has(category)) data.coverage.push({
        platform: raw.platform, category, status: 'unavailable', rows: null, observedRows: null,
        includedInPool: false, sourceUrl: sourceURL(raw), observedAt: raw.limitation.observedAt,
        batchId: raw.batchId,
        attemptStatus: raw.limitation.text.includes('尝试居家+影视时触发') ? category==='影视'?'blocked_on_query':'not_attempted_after_quota' : 'unknown',
        attemptBasis: '原始 limitation.text；保留原文，只有明确的居家+影视触发记录支持此区分。',
        note: raw.limitation.text + (raw.limitation.text.includes('尝试居家+影视时触发')?(category==='影视'?'；影视查询触发额度限制，未取得本类目有效结果。':'；额度停止后未继续尝试本类目。'):'；本类目具体尝试状态未记录。')+'未推算账号数。'
      });
      data.log.push({ date: raw.limitation.observedAt, action: '抖音类目遍历停止', result: raw.limitation.text, platform: raw.platform });
    }
  }
  data.accounts = [...byUID.values()].sort((a, b) => a.uid.localeCompare(b.uid, 'en'));
  for (const a of data.accounts) {
    a.sourceCategories = unique(a.provenance.map(p => p.sourceCategory));
    a.sourceBatchIds = unique(a.provenance.map(p => p.batchId));
    a.sourceRowCount = a.provenance.length;
  }
  data.meta.observedAt = data.log.map(l => l.date).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) || '';
  data.methods = [
    { id: 'import-scope', title: '供应商候选池与原平台证据分层', body: '只有实际可见的有效表格行进入账号池。审计过渡表格不入池，原始批次完整保留。供应商行仅证明当时页面显示这些字段，不证明作者身份、目标用户或情绪趋势。', sources: RAW_FILES },
    { id: 'identity-provenance', title: '去重与原值保留', body: '以平台+publicId作为此次去重键；不以名字合并，也不以providerRow作为稳定键。相同键展示最近有效记录，每条来源的列名、原行、筛选、排序、时间、序号均保留。展示值差额不作增长判断。', sources: RAW_FILES },
    { id: 'platform-comparability', title: '平台口径与未知', body: '小红书记录近7天笔记数；抖音页面整体写近30日，平均点赞分母与更新机制仍未知，因此抖音notes7留空。约数转换仅用于筛选。未访问的类目保持unavailable、行数null。', sources: ['xhs-all-01', 'dy-all-01', 'dy-category-sweep-01'] },
    { id: 'frozen-panel', title: '固定面板不追随读取结果换样', body: '只有state已冻结且有frozenAt的文件才能建立固定面板。完整冻结规则和原始槽位保存在panels；后续核验另记。选中仅意味着观察槽位，不能自动标为合格作者或目标受众。', sources: [] }
  ];
  return data;
}

function attachPanel(data, input) {
  const panel = input.raw;
  assert(['frozen_before_native_light_reading','frozen_before_extension_native_light_reading'].includes(panel.state) && typeof panel.frozenAt === 'string', input.file + ': not a frozen panel');
  assert(Array.isArray(panel.selected) && panel.selected.length, input.file + ': no selected slots');
  const platforms = unique(panel.selected.map(s => s.platform));
  assert(platforms.length === 1, input.file + ': expected single-platform panel');
  const platform = platforms[0], panelId = panel.panelId || panel.proposalId;
  assert(typeof panelId === 'string' && panelId, input.file + ': panel id missing');
  for (const expected of panel.sourceInputs || panel.inputs || []) {
    const actual = data.sourceBatches.find(s => s.file === expected.file);
    assert(actual && actual.sha256 === expected.sha256, input.file + ': frozen source hash mismatch: ' + expected.file);
  }
  const seen = new Set();
  for (const selected of panel.selected) {
    const uid = platform + ':' + selected.publicId;
    assert(!seen.has(uid), input.file + ': duplicate publicId in frozen panel'); seen.add(uid);
    const account = data.accounts.find(a => a.uid === uid);
    assert(account, input.file + ': selected account absent from valid pool: ' + uid);
    const selectionSource = account.provenance.find(p => p.batchId === selected.sourceBatchId && p.rowOrdinal === selected.sourceRowOrdinal &&
      (selected.sourceBatchIndex == null || p.sourceBatchIndex === selected.sourceBatchIndex));
    assert(selectionSource, input.file + ': selection source cannot be traced: ' + uid);
    account.panelMembership = [...(account.panelMembership || []), {
      panelId, slotId: selected.slotId, selectionStratum: selected.sourceCategory,
      assignedRankBand: clone(selected.assignedRankBand || []),
      attemptStatus: '未合并原平台读取记录', frozenAt: panel.frozenAt,
      sourceBatchId: selected.sourceBatchId, sourceBatchIndex: selected.sourceBatchIndex ?? null,
      sourceRowOrdinal: selected.sourceRowOrdinal, selectionReason: selected.selectionReason || null,
      cohortKind: panel.cohortKind ?? null, designTiming: panel.designTiming ?? null,
      originalSelection: clone(selected)
    }];
  }
  data.panels.push({ file: input.file, sha256: input.sha256, raw: clone(panel) });
  data.meta.panelSummary.push({ platform, panelId, frozenAt: panel.frozenAt,
    configVersion: panel.algorithm?.version || panel.schemaVersion,
    frozenSlots: panel.selected.length, attempted: null, qualified: null, unresolved: null,
    inaccessible: null, readingInsufficient: null, openPool: null,
    qualificationScope: '冻结名单≠原平台核验；本快照尚未合并原生读取结果，各读取状态数未知。',
    scope: panel.scope, readingBudget: panel.readingBudget, cohortKind:panel.cohortKind??null,designTiming:panel.designTiming??null,oldMatrixAlreadyObserved:panel.oldMatrixAlreadyObserved??panel.designTiming?.oldMatrixAlreadyObserved??null });
  data.log.push({ date: panel.frozenAt, action: '冻结' + platform + '固定面板', result: panel.selected.length + '个观察槽位；读取状态另记，失败不替换。', platform });
}

function mergeNativeObservations(data, nativeInput, adapter = applyNativeObservations) {
  if (!nativeInput) { data.meta.nativeObservations = { status: 'absent', note: '尚无额外原平台读取输入。' }; return; }
  assert(typeof adapter === 'function', 'native-observations.json exists but its schema adapter is not agreed. No data was published or silently merged.');
  adapter(data, clone(nativeInput.raw));
  data.meta.nativeObservations = { status: 'merged', file: nativeInput.file, sha256: nativeInput.sha256 };
}

function computeReport(data) {
  return {
    version: 1,
    platforms: unique(data.accounts.map(a => a.platform)).map(platform => {
      const accounts = data.accounts.filter(a => a.platform === platform);
      const coverage = data.coverage.filter(c => c.platform === platform);
      const native = (data.nativeSource?.observations || []).filter(o => o.platform === platform);
      const deep = (data.deepSource?.observations || []).filter(o => o.platform === platform);
      return { platform, uniqueAccounts: accounts.length,
        validSourceRows: accounts.reduce((n, a) => n + a.provenance.length, 0),
        providerEvidenceRows: data.evidence.filter(e => e.platform === platform && e.status === 'provider_only').length,
        nativeObservationAttempts: native.length,
        nativePostCardRecords: native.reduce((n, o) => n + o.posts.length, 0),
        nativePublishedDateRecords: native.reduce((n, o) => n + o.posts.filter(p => p.publishedAtRaw != null).length, 0),
        nativeCommentsReadReported: native.every(o => Number.isInteger(o.coverage?.commentsRead))
          ? native.reduce((n, o) => n + o.coverage.commentsRead, 0) : null,
        nativeLimitedEvidenceRows: data.evidence.filter(e => e.platform === platform && e.scopeLimited === true && ['profile_cards', 'post_card', 'access_attempt'].includes(e.type)).length,
        deepPostObservationRecords: deep.length,
        deepDistinctPosts: new Set(deep.map(o => o.noteId)).size,
        deepCommentRecords: deep.reduce((n, o) => n + o.comments.length, 0),
        deepSameAccountComparisonGroups: new Set(deep.filter(o=>['T','C'].includes(o.pairRole)).map(o => o.slotId)).size,
        deepDiagnosticPosts:deep.filter(o=>o.pairRole==='D').length,
        deepGroupingScope:'deepSameAccountComparisonGroups 按有T/C角色的槽位计窗口，含缺C的诊断窗口；deepDiagnosticPosts仅统计角色D，不等于评论编码全部诊断帖。核心/诊断/外部分母以独立编码汇总的analysisCohort为准，资格轴与分析用途分开。',
        deepExternalPosts:deep.filter(o=>o.pairRole==='X').length,
        deepPanelCommentRecords:deep.filter(o=>o.pairRole!=='X').reduce((n,o)=>n+o.comments.length,0),
        deepExternalCommentRecords:deep.filter(o=>o.pairRole==='X').reduce((n,o)=>n+o.comments.length,0),
        deepAuthorExclusionsKnownSum: deep.reduce((n, o) => n + (o.excludedAuthorComments ?? 0), 0),
        deepAuthorExclusionsUnknownObservations: deep.filter(o => o.excludedAuthorComments == null).length,
        deepCommentCountScope: '评论记录，不是独立用户数；别名只在本帖内有效。作者排除合计仅覆盖已明确记录的帖子。',
        sourceCategories: unique(coverage.filter(c => c.includedInPool && c.category !== '全部').map(c => c.category)).length,
        excludedAuditBatches: coverage.filter(c => c.status === 'audit_excluded').length,
        excludedAuditRows: coverage.filter(c => c.status === 'audit_excluded').reduce((n, c) => n + c.observedRows, 0),
        unavailableCategories: coverage.filter(c => c.status === 'unavailable').length,
        followersUnknown: accounts.filter(a => a.followers == null).length,
        followersApproximate: accounts.filter(a => a.followersApproximate).length,
        originalURLs: accounts.filter(a => a.originalUrl).length,
        fixedPanels: data.meta.panelSummary.filter(p => p.platform === platform).map(p => ({ panelId: p.panelId, frozenSlots: p.frozenSlots, frozenAt: p.frozenAt,
          attempted: p.attempted, qualified: p.qualified, unresolved: p.unresolved, inaccessible: p.inaccessible,
          excluded: p.excluded ?? null, readingInsufficient: p.readingInsufficient, unattempted: p.unattempted ?? null })) };
    }),
    events: data.events.length, evidenceKinds: unique(data.evidence.map(e => e.type)),
    nativeObservations: data.meta.nativeObservations, deepObservations: data.meta.deepObservations, modelCoding: data.meta.modelCoding, contentMap:data.meta.contentMap,
    eventCandidates:data.meta.eventCandidates,
    codingDenominators:data.modelCoding?.summary?.raw.denominators||null
  };
}
function buildSnapshot(options = {}) {
  const researchDir = options.researchDir || DEFAULT_RESEARCH;
  const raws = RAW_FILES.map(name => { const file = 'raw/' + name + '.json'; const v = readJSON(path.join(researchDir, file)); return { file, raw: v.value, sha256: v.sha256 }; });
  const data = createBaseData(raws);
  for (const file of PANEL_FILES) if (fs.existsSync(path.join(researchDir, file))) {
    const p = readJSON(path.join(researchDir, file));
    for(const prior of p.value.priorDesignInputs||[]) {const actual=readJSON(path.join(researchDir,path.basename(prior.file)));assert(actual.sha256===prior.sha256,file+': prior design hash mismatch '+prior.file);}
    attachPanel(data, { file, raw: p.value, sha256: p.sha256 });
  }
  const nativeInputs=options.nativeInput===undefined?['native-observations.json','native-extension-observations.json','native-dy-observations.json'].filter(f=>fs.existsSync(path.join(researchDir,f))).map(file=>({file,...readJSON(path.join(researchDir,file))})):
    options.nativeInput===null?[]:[{file:'native-observations.json',value:options.nativeInput,sha256:sha256(JSON.stringify(options.nativeInput))}];
  if(nativeInputs.length) {
    for(const input of nativeInputs)assert(input.value.schemaVersion===1&&Array.isArray(input.value.observations),input.file+': invalid native envelope');
    const combined={schemaVersion:1,observations:nativeInputs.flatMap(i=>i.value.observations)};
    mergeNativeObservations(data,{file:nativeInputs.map(i=>i.file).join(' + '),raw:combined,sha256:sha256(JSON.stringify(combined))},options.nativeAdapter);
    data.nativeSources=nativeInputs.map(i=>({file:i.file,sha256:i.sha256,raw:clone(i.value)}));
    data.meta.nativeObservations.inputs=nativeInputs.map(i=>({file:i.file,sha256:i.sha256}));
  } else mergeNativeObservations(data,null,options.nativeAdapter);
  const deepInputs=options.deepInput===undefined?['deep-observations.json','deep-extension-observations.json','deep-crosscheck-observations.json'].filter(f=>fs.existsSync(path.join(researchDir,f))).map(file=>({file,...readJSON(path.join(researchDir,file))})):
    options.deepInput===null?[]:[{file:'deep-observations.json',value:options.deepInput,sha256:sha256(JSON.stringify(options.deepInput))}];
  if (deepInputs.length) {
    for(const i of deepInputs)assert(i.value.schemaVersion===1&&Array.isArray(i.value.observations),i.file+': invalid deep envelope');
    const combined={schemaVersion:1,observations:deepInputs.flatMap(i=>i.value.observations)};
    applyDeepObservations(data,combined);
    data.deepSources=deepInputs.map(i=>({file:i.file,sha256:i.sha256,raw:clone(i.value)}));
    data.meta.deepObservations = { status: 'merged', file:deepInputs.map(i=>i.file).join(' + '),sha256:sha256(JSON.stringify(combined)),inputs:deepInputs.map(i=>({file:i.file,sha256:i.sha256})) };
  } else data.meta.deepObservations = { status: 'absent', note: '尚无额外局部深读输入。' };
  applyCoding(data, loadCoding(researchDir, options.codingPath));
  applyContentMap(data,loadContentMap(researchDir,options.contentMapPath));
  applyResearchAttachments(data,researchDir,options);
  applyCandidates(data,researchDir,options.candidatePath);
  data.log.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  data.meta.observedAt = data.log.map(l => l.date).at(-1) || data.meta.observedAt;
  const validation = Core.validateData(data);
  const report = computeReport(data);
  report.validationWarnings = validation.warnings;
  return { data, report };
}
function writeSnapshot(result, outputDir = DEFAULT_OUTPUT) {
  const json = JSON.stringify(result.data, null, 2) + '\n';
  assert(Buffer.byteLength(json) <= Core.MAX_BYTES, 'Snapshot exceeds website import limit');
  const script = '/* Generated by ../pipeline/build-snapshot.cjs. Edit raw captures, never this generated file. */\nwindow.RESEARCH_DATA = ' +
    JSON.stringify(result.data, null, 2).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + ';\n';
  fs.mkdirSync(outputDir, { recursive: true });
  const previous = path.join(outputDir,'snapshot.json');
  if (fs.existsSync(previous)) archiveSnapshot(outputDir,fs.readFileSync(previous,'utf8'));
  archiveSnapshot(outputDir,json);
  fs.writeFileSync(path.join(outputDir, 'snapshot.json'), json, 'utf8');
  fs.writeFileSync(path.join(outputDir, 'data.js'), script, 'utf8');
  fs.writeFileSync(path.join(outputDir, 'build-report.json'), JSON.stringify(result.report, null, 2) + '\n', 'utf8');
  writeStandalone(outputDir);
}
function archiveSnapshot(outputDir,json) {
  const parsed=JSON.parse(json), digest=sha256(json), stamp=typeof parsed.meta?.observedAt==='string' ? parsed.meta.observedAt.replace(/[^0-9TZ]/g,'').slice(0,20) : 'undated';
  const folder=path.join(outputDir,'snapshots');fs.mkdirSync(folder,{recursive:true});
  const target=path.join(folder,(stamp||'undated')+'-'+digest.slice(0,16)+'.json');
  try {fs.writeFileSync(target,json,{encoding:'utf8',flag:'wx'});}
  catch(e){if(e.code!=='EEXIST'||fs.readFileSync(target,'utf8')!==json)throw e;}
  return target;
}
if (require.main === module) {
  try {
    const options={},args=process.argv.slice(2);let outputDir;
    while(args.length){const flag=args.shift(),value=args.shift();if(!value)throw new Error('Missing value for '+flag);if(flag==='--research-dir')options.researchDir=path.resolve(value);else if(flag==='--output-dir')outputDir=path.resolve(value);else if(flag==='--coding')options.codingPath=value==='none'?null:value;else throw new Error('Unknown option '+flag);}
    const result = buildSnapshot(options); writeSnapshot(result,outputDir); console.log(JSON.stringify(result.report, null, 2)); }
  catch (error) { console.error('Snapshot build failed: ' + error.message); process.exitCode = 1; }
}
module.exports = { RAW_FILES, parseDisplayNumber, captureUnits, createBaseData, attachPanel, mergeNativeObservations, computeReport, buildSnapshot, archiveSnapshot, writeSnapshot };
